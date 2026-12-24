/**
 * The one place to rename the app. The web manifest, the page title and every
 * screen read from here. "Knurl" is a working title: the diamond pattern cut
 * into a barbell so your hands don't slip.
 */
export const APP_NAME = 'Knurl';
export const APP_DESCRIPTION = 'A gym log that lives on your phone. No account, no server.';

/** Name of the IndexedDB database. Changing it would orphan existing data. */
export const DB_NAME = 'gym-app';

/** Bumped when the backup file layout changes. */
export const BACKUP_FORMAT = 1;
