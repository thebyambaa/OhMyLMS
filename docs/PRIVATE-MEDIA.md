# Private learner media

Learners' photos and recordings are personal data. They are kept outside the web root and are
served only through permission-checked handlers.

## Storage

`Downloads\PrivateFiles::folder( name )` resolves a folder under `OHMYLMS_IMPORT_PRIVATE_DIR`. The
folder must sit outside both `ABSPATH` and the web server's document root, or it is refused.

| Feature                   | Folder           | Key                         | Playback                                                  |
| ------------------------- | ---------------- | --------------------------- | --------------------------------------------------------- |
| Journal photos/recordings | `journal-media`  | `<uuid>.<ext>`              | `GET ohmylms/v1/journal/media/{id}?_wpnonce=…` (REST)     |
| Recorded quiz answers     | `response-media` | `<owner id>-<32 hex>.<ext>` | `admin-post.php?action=ohmylms_response_media&file=<key>` |

Both stream through `Downloads\MediaStream::send()`. It supports byte ranges (206) for seeking and
sends a fixed content type with `nosniff`, `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`
and `Content-Security-Policy: default-src 'none'; sandbox`.

## Recorded quiz answers

- `POST ohmylms/v1/response-media` checks the file the same way as before: size, type and file
  signature, and at most 30 per hour. The file is then stored privately, and the route returns
  `{ url, private: true }`. The answer keeps that `url`.
- The link is stable and carries no nonce, because it is stored in the answer and played back
  later by other people. Media elements send cookies but no nonce header, so playback uses
  admin-post with the normal login cookie. It is a read-only GET.
- Who can play a recording (`Assessment\ResponseMediaFiles::status()`):
    - Signed-out visitors get 401.
    - The learner who recorded it can play it. The owner comes from the key.
    - Administrators (`manage_options`) can play it.
    - So can anyone who can grade (`Quiz\GradingPolicy::can_grade()`) a quiz in which **that
      learner's own** stored answer contains the key. Pasting the link into someone else's answer
      gives nobody access.
    - Everyone else gets 403.
    - A malformed key or a missing file gets 404.
    - The filter `ohmylms_response_media_can_view( $allowed, $key, $owner )` can narrow or widen
      access.
- If a site has no private storage configured, uploads fall back to the earlier public
  `uploads/ohmylms-responses/` behaviour so quizzes keep working.

### Migrating recordings saved before this change

Older answers point at public `uploads/ohmylms-responses/…` URLs.

- An hourly WP-Cron batch (`ohmylms_response_media_migrate`, 50 answers per run) does the move:
    - It moves each linked file into private storage as `<student id>-<same hex>.<ext>`.
    - It rewrites every answer that links to it, including nested structured parts. It
      unserializes the answer and serializes it again; it never edits the serialized string in
      place.
    - It then deletes the public copy.
- Links whose file is missing, and links on other hosts, are left unchanged.
- Progress is kept in `ohmylms_response_media_migration`. The value is the last answer ID, or
  `done`.
- To turn the batch off: `add_filter( 'ohmylms_response_media_auto_migrate', '__return_false' )`.
- To move everything now, or check what would move:

```sh
wp ohmylms response-media migrate --dry-run
wp ohmylms response-media migrate [--batch=200]
wp ohmylms response-media status   # files still in uploads/ohmylms-responses
```

Run it again whenever you like: files that were already moved are reused. A public file that no
answer links to is listed by `status`, never deleted automatically.

## Journal upload retention

A journal photo or recording is uploaded before its post is saved. If the post is never saved, the
upload is left as an orphan.

- The hourly event `ohmylms_journal_purge_orphans` (`Journal\Retention`) deletes the private file
  and then the row. It removes at most 200 per run.
- It only takes orphans (`post_id = 0`) older than the window. The window is set by the
  `ohmylms_journal_orphan_hours` option (default 24, minimum 1), and the filter of the same name
  can override it.
- Only orphans inside the window count toward the pending-upload throttle, so stale ones never
  block a learner.
- Both events are cleared on plugin deactivation.
