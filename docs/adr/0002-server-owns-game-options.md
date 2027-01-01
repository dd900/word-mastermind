# Server owns the dictionary catalog and the allowed game options

The UI can choose a dictionary and an attempt count, so the server publishes what is legal: a dictionary list with language, word length, and usable word count, and the allowed bounds for attempts. The client does not hardcode limits. Starting a game validates both values; an unknown dictionary is rejected instead of silently falling back to the default, which would now hide a picker bug.

## Consequences

- Saved browser preferences must be checked against the server's list before being used.
- Word counts and lengths shown in the picker come from the sanitized dictionary (CRLF stripped, unplayable words removed), not from the filename or raw line count.
