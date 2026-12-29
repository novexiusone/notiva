//! Moving a row out of its database: it becomes an ordinary page.

use super::{Storage, StorageError};
use crate::domain::{Page, PageKind};

impl Storage {
    /// Makes a row an ordinary page below `page_id`, or at the top level. Its
    /// values go, and so do the relations from and to it; `lines` keeps them
    /// readable, as a list at the top of the page.
    pub async fn move_row_out(
        &self,
        row_id: &str,
        page_id: Option<&str>,
        lines: &[String],
    ) -> Result<Page, StorageError> {
        // Writers wait while a page is moved to or from the trash.
        let _write = self.write_gate.read().await;
        let pages = self.list_pages().await?;
        let find = |id: &str| {
            pages
                .iter()
                .find(|page| page.id == id)
                .ok_or_else(|| StorageError::NotFound(format!("page {id}")))
        };
        if find(row_id)?.database_id.is_none() {
            return Err(StorageError::Invalid(format!(
                "page {row_id} is not a row of a database"
            )));
        }
        self.guard_content(row_id).await?;
        if let Some(target) = page_id {
            // Walk up from the target: meeting the row means a cycle.
            let mut current = Some(target);
            while let Some(id) = current {
                if id == row_id {
                    return Err(StorageError::Invalid(
                        "a row cannot be moved into itself or one of its subpages".into(),
                    ));
                }
                current = find(id)?.parent_id.as_deref();
            }
            if find(target)?.kind == PageKind::Database {
                return Err(StorageError::Invalid(
                    "a page cannot be moved into a database".into(),
                ));
            }
            self.guard_content(target).await?;
        }

        let position = pages
            .iter()
            .filter(|page| page.parent_id.as_deref() == page_id && page.database_id.is_none())
            .count() as f64;

        self.db
            .query(format!(
                "BEGIN TRANSACTION;
                 {guard}
                 LET $row = type::record('page', $id);
                 UPDATE $row SET
                     parent = IF $parent_id = NONE {{ NONE }}
                         ELSE {{ type::record('page', $parent_id) }},
                     database = NONE, props = NONE, props_text = NONE,
                     position = $position, updated_at = time::now();
                 DELETE (SELECT VALUE id FROM row_link WHERE in = $row);
                 DELETE (SELECT VALUE id FROM row_link WHERE out = $row);
                 LET $first = (SELECT VALUE position FROM block
                     WHERE page = $row AND parent = NONE ORDER BY position LIMIT 1)[0] ?? 0.0;
                 FOR $index IN $indexes {{
                     CREATE type::record('block', $ids[$index]) SET
                         page = $row,
                         position = $first - <float> (array::len($lines) - $index),
                         type = 'bulletListItem',
                         props = {{}},
                         content = [{{ type: 'text', text: $lines[$index], styles: {{}} }}],
                         text = $lines[$index];
                 }};
                 COMMIT TRANSACTION;",
                guard = super::pages::guard_content_sql()
            ))
            .bind(("id", row_id.to_owned()))
            .bind(("parent_id", page_id.map(str::to_owned)))
            .bind(("position", position))
            .bind(("lines", lines.to_vec()))
            .bind(("indexes", (0..lines.len() as i64).collect::<Vec<_>>()))
            .bind((
                "ids",
                lines
                    .iter()
                    .map(|_| uuid::Uuid::new_v4().to_string())
                    .collect::<Vec<_>>(),
            ))
            .await?
            .check()?;

        self.find_page(row_id)
            .await?
            .ok_or_else(|| StorageError::NotFound(format!("page {row_id}")))
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::domain::{Block, CellValue, PageLock, PropertyType, Row};

    async fn storage() -> Storage {
        Storage::open_in_memory().await.unwrap()
    }

    /// A database below a page, with one row per title.
    async fn database(storage: &Storage, titles: &[&str]) -> (String, String, Vec<Row>) {
        let host = storage.create_page(None).await.unwrap().id;
        let database = storage.create_database(Some(&host)).await.unwrap().page.id;
        let mut rows = Vec::new();
        for title in titles {
            let row = storage.create_row(&database).await.unwrap();
            storage.rename_page(&row.id, title).await.unwrap();
            rows.push(row);
        }
        (host, database, rows)
    }

    fn paragraph(id: &str, text: &str) -> Block {
        serde_json::from_value(json!({
            "id": id,
            "type": "paragraph",
            "content": [{ "type": "text", "text": text, "styles": {} }],
        }))
        .unwrap()
    }

    #[tokio::test]
    async fn a_row_becomes_a_page_with_its_values_as_a_list_above_its_text() {
        let storage = storage().await;
        let (host, database, rows) = database(&storage, &["One", "Two"]).await;
        let note = storage
            .create_property(&database, "Note", PropertyType::Text, None)
            .await
            .unwrap();
        let related = storage
            .create_property(
                &database,
                "Related",
                PropertyType::Relation,
                Some(&database),
            )
            .await
            .unwrap();
        let (moved, other) = (&rows[0].id, &rows[1].id);
        storage
            .set_cell(moved, &note.id, CellValue::Text("hello".into()))
            .await
            .unwrap();
        for (from, to) in [(moved, other), (other, moved)] {
            storage
                .set_cell(from, &related.id, CellValue::Relation(vec![to.clone()]))
                .await
                .unwrap();
        }
        storage
            .save_blocks(moved, &[paragraph("own", "Text")])
            .await
            .unwrap();

        let page = storage
            .move_row_out(
                moved,
                Some(&host),
                &["Note: hello".into(), "Related: Two".into()],
            )
            .await
            .unwrap();

        assert_eq!(page.parent_id.as_deref(), Some(host.as_str()));
        assert_eq!(page.database_id, None);
        assert_eq!(page.title, "One");
        let left = storage.list_rows(&database).await.unwrap();
        assert_eq!(left.len(), 1);
        assert_eq!(left[0].cells.get(&related.id), None);
        let text: Vec<String> = storage
            .load_blocks(moved)
            .await
            .unwrap()
            .iter()
            .map(Block::plain_text)
            .collect();
        assert_eq!(text, ["Note: hello", "Related: Two", "Text"]);
    }

    #[tokio::test]
    async fn a_row_goes_to_the_top_level_without_lines() {
        let storage = storage().await;
        let (_, _, rows) = database(&storage, &["One"]).await;

        let page = storage.move_row_out(&rows[0].id, None, &[]).await.unwrap();

        assert_eq!(page.parent_id, None);
        assert!(storage.load_blocks(&page.id).await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn a_refused_move_changes_nothing() {
        let storage = storage().await;
        let (host, database, rows) = database(&storage, &["One"]).await;
        let row = rows[0].id.clone();
        let below = storage.create_page(Some(&row)).await.unwrap().id;

        for target in [row.clone(), below, database.clone()] {
            let error = storage
                .move_row_out(&row, Some(&target), &[])
                .await
                .unwrap_err();
            assert!(matches!(error, StorageError::Invalid(_)), "{error}");
        }
        for (locked, lock) in [
            (&host, PageLock::Content),
            (&row, PageLock::Content),
            (&database, PageLock::All),
        ] {
            storage.set_lock(locked, lock).await.unwrap();
            let error = storage
                .move_row_out(&row, Some(&host), &["Line".into()])
                .await
                .unwrap_err();
            assert!(matches!(error, StorageError::Locked(_)), "{error}");
            storage.set_lock(locked, PageLock::None).await.unwrap();
        }

        assert_eq!(storage.list_rows(&database).await.unwrap().len(), 1);
        assert!(storage.load_blocks(&row).await.unwrap().is_empty());
    }
}
