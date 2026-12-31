//! The built-in database "Notes" (SPEC-notes). It is an ordinary database;
//! only its id and the id of its `Created` property are remembered.

use surrealdb::types::SurrealValue;
use uuid::Uuid;

use super::{Storage, StorageError};
use crate::domain::{Page, PageKind, PropertyType, SelectOption};

const TITLE: &str = "Notes";
const TYPE_NAME: &str = "Type";
/// The options of `Type` with their colours.
const TYPE_OPTIONS: [(&str, &str); 3] =
    [("Reference", "blue"), ("Log", "gray"), ("Idea", "yellow")];
const CREATED_NAME: &str = "Created";

#[derive(SurrealValue)]
struct Config {
    database: String,
    created_property: String,
}

impl Storage {
    /// The Notes database, created when there is none: at the first use, and
    /// again after the user deleted it.
    pub async fn open_notes_database(&self) -> Result<Page, StorageError> {
        let _one_at_a_time = self.notes_gate.lock().await;
        if let Some(config) = self.notes_config().await?
            && let Some(page) = self.find_page(&config.database).await?
            && page.kind == PageKind::Database
        {
            return Ok(page);
        }

        let database = self.create_database(None).await?;
        let id = database.page.id;
        match self.set_up_notes_database(&id).await {
            Ok(page) => Ok(page),
            Err(error) => {
                // A half set up database must not stay behind.
                let _ = self.delete_page(&id).await;
                Err(error)
            }
        }
    }

    /// The property that is set to today on a new row of `database_id`: the
    /// `Created` date of the Notes database, as long as it is still a date.
    pub(super) async fn date_set_on_new_row(
        &self,
        database_id: &str,
    ) -> Result<Option<String>, StorageError> {
        let Some(config) = self.notes_config().await? else {
            return Ok(None);
        };
        if config.database != database_id {
            return Ok(None);
        }
        Ok(self
            .find_property(&config.created_property)
            .await?
            .filter(|property| property.kind == PropertyType::Date)
            .map(|property| property.id))
    }

    async fn set_up_notes_database(&self, id: &str) -> Result<Page, StorageError> {
        let page = self.rename_page(id, TITLE).await?;
        let select = self
            .create_property(id, TYPE_NAME, PropertyType::Select, None)
            .await?;
        let options = TYPE_OPTIONS.map(|(name, color)| SelectOption {
            id: Uuid::new_v4().to_string(),
            name: name.into(),
            color: color.into(),
        });
        self.update_property(&select.id, None, Some(&options))
            .await?;
        let created = self
            .create_property(id, CREATED_NAME, PropertyType::Date, None)
            .await?;

        self.db
            .query(
                "UPSERT notes_config:main SET database = $database,
                     created_property = $created_property",
            )
            .bind(("database", id.to_owned()))
            .bind(("created_property", created.id))
            .await?
            .check()?;
        Ok(page)
    }

    async fn notes_config(&self) -> Result<Option<Config>, StorageError> {
        Ok(self
            .db
            .query("SELECT database, created_property FROM ONLY notes_config:main")
            .await?
            .check()?
            .take(0)?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::CellValue;

    async fn storage() -> Storage {
        Storage::open_in_memory().await.unwrap()
    }

    fn today() -> String {
        chrono::Local::now().date_naive().to_string()
    }

    #[tokio::test]
    async fn the_notes_database_is_created_once() {
        let storage = storage().await;

        let first = storage.open_notes_database().await.unwrap();
        let second = storage.open_notes_database().await.unwrap();

        assert_eq!(first.id, second.id);
        assert_eq!(first.title, "Notes");
        let database = storage.load_database(&first.id).await.unwrap();
        let names: Vec<_> = database
            .properties
            .iter()
            .map(|p| p.name.as_str())
            .collect();
        assert_eq!(names, ["Type", "Created"]);
        let options: Vec<_> = database.properties[0]
            .options
            .iter()
            .map(|option| option.name.as_str())
            .collect();
        assert_eq!(options, ["Reference", "Log", "Idea"]);
    }

    #[tokio::test]
    async fn two_calls_at_once_create_one_database() {
        let storage = storage().await;

        let (first, second) =
            tokio::join!(storage.open_notes_database(), storage.open_notes_database());

        assert_eq!(first.unwrap().id, second.unwrap().id);
    }

    #[tokio::test]
    async fn a_deleted_notes_database_is_replaced() {
        let storage = storage().await;
        let first = storage.open_notes_database().await.unwrap();
        storage.delete_page(&first.id).await.unwrap();

        let second = storage.open_notes_database().await.unwrap();

        assert_ne!(first.id, second.id);
    }

    #[tokio::test]
    async fn a_new_note_is_dated_today() {
        let storage = storage().await;
        let notes = storage.open_notes_database().await.unwrap();
        let created = storage.load_database(&notes.id).await.unwrap().properties[1]
            .id
            .clone();

        let row = storage.create_row(&notes.id).await.unwrap();

        let expected = CellValue::Date(today());
        assert_eq!(row.cells.get(&created), Some(&expected));
        let rows = storage.list_rows(&notes.id).await.unwrap();
        assert_eq!(rows[0].cells.get(&created), Some(&expected));
    }

    #[tokio::test]
    async fn a_row_is_not_dated_without_the_property_or_elsewhere() {
        let storage = storage().await;
        let notes = storage.open_notes_database().await.unwrap();
        let other = storage.create_database(None).await.unwrap();
        storage
            .create_property(&other.page.id, "Created", PropertyType::Date, None)
            .await
            .unwrap();
        assert!(
            storage
                .create_row(&other.page.id)
                .await
                .unwrap()
                .cells
                .is_empty()
        );

        let created = storage.load_database(&notes.id).await.unwrap().properties[1]
            .id
            .clone();
        storage.delete_property(&created).await.unwrap();

        assert!(
            storage
                .create_row(&notes.id)
                .await
                .unwrap()
                .cells
                .is_empty()
        );
    }
}
