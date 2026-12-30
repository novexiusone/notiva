-- The built-in Notes database: one record, `notes_config:main`. It remembers
-- which database it is and which property is set to today on a new note.
DEFINE TABLE notes_config SCHEMAFULL;
DEFINE FIELD database ON notes_config TYPE string;
DEFINE FIELD created_property ON notes_config TYPE string;
