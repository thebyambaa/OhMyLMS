<?php // phpcs:ignore WordPress.Files.FileName -- Composer PSR-4 class/file mapping.
/**
 * Private storage, permission-checked playback and migration for recorded quiz responses.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Assessment;

use OhMyLMS\Downloads\MediaStream;
use OhMyLMS\Downloads\PrivateFiles;
use OhMyLMS\Quiz\GradingPolicy;

defined( 'ABSPATH' ) || exit;

/**
 * Recordings live outside the web root (the PrivateFiles boundary, like journal media) under a key
 * `<owner id>-<32 hex>.<ext>`. The answer keeps a stable link to admin-post.php, which serves the
 * file only to the learner who recorded it, a site administrator, or someone who may grade
 * ({@see GradingPolicy::can_grade()}) a quiz whose stored answer by that learner holds the link.
 *
 * Sites without private storage (OHMYLMS_IMPORT_PRIVATE_DIR unset) keep the earlier public
 * uploads/ohmylms-responses behaviour so quizzes do not break. Public files written before this
 * change are moved in hourly batches, or at once with `wp ohmylms response-media migrate`.
 */
final class ResponseMediaFiles {

	const FOLDER = 'response-media';
	const ACTION = 'ohmylms_response_media';
	const HOOK   = 'ohmylms_response_media_migrate';
	const CURSOR = 'ohmylms_response_media_migration';
	const BATCH  = 50;
	const KEY    = '/^([1-9]\d{0,19})-([a-f0-9]{32})\.(webm|ogg|oga|ogv|mp3|m4a|mp4|wav)$/D';
	const LEGACY = '#/ohmylms-responses/((?:\d{4}/\d{2}/)?)([a-f0-9]{32})\.(webm|ogg|oga|ogv|mp3|m4a|mp4|wav)$#D';
	const MIME   = array(
		'webm' => 'video/webm',
		'ogg'  => 'audio/ogg',
		'oga'  => 'audio/ogg',
		'ogv'  => 'video/ogg',
		'mp3'  => 'audio/mpeg',
		'm4a'  => 'audio/mp4',
		'mp4'  => 'video/mp4',
		'wav'  => 'audio/wav',
	);

	/** Register playback, the migration batch and the WP-CLI command. */
	public static function init() {
		add_action( 'admin_post_' . self::ACTION, array( __CLASS__, 'deliver' ) );
		add_action( 'admin_post_nopriv_' . self::ACTION, array( __CLASS__, 'deliver' ) );
		add_action( 'init', array( __CLASS__, 'schedule' ), 32 );
		add_action( self::HOOK, array( __CLASS__, 'run_scheduled' ) );
		add_action( 'ohmylms_plugin_deactivated', array( __CLASS__, 'unschedule' ) );
		if ( defined( 'WP_CLI' ) && WP_CLI && class_exists( '\WP_CLI' ) ) {
			\WP_CLI::add_command( 'ohmylms response-media', ResponseMediaCommand::class );
		}
	}

	/**
	 * Private folder, created on demand.
	 *
	 * @param bool $create Whether to create it.
	 * @return string|null
	 */
	public static function directory( $create = false ) {
		return PrivateFiles::folder( self::FOLDER, $create );
	}

	/**
	 * Move a verified upload into private storage.
	 *
	 * @param string $tmp       Uploaded temp file.
	 * @param string $extension Verified extension.
	 * @param int    $owner     Uploading user.
	 * @return string|null Key, or null when private storage is not available or the move failed.
	 */
	public static function store_upload( $tmp, $extension, $owner ) {
		$directory = self::directory( true );
		if ( ! $directory || ! isset( self::MIME[ $extension ] ) || (int) $owner < 1 ) {
			return null;
		}
		$key = (int) $owner . '-' . bin2hex( random_bytes( 16 ) ) . '.' . $extension;
		// phpcs:ignore WordPress.WP.AlternativeFunctions.rename_rename -- PHP verifies the upload while moving it outside the web root.
		return move_uploaded_file( $tmp, $directory . $key ) ? $key : null;
	}

	/**
	 * Stable playback link stored in the answer.
	 *
	 * @param string $key Private file key.
	 * @return string
	 */
	public static function url( $key ) {
		return add_query_arg(
			array(
				'action' => self::ACTION,
				'file'   => rawurlencode( $key ),
			),
			admin_url( 'admin-post.php' )
		);
	}

	/**
	 * Parse a key.
	 *
	 * @param mixed $key Candidate key.
	 * @return array{owner: int, extension: string}|null
	 */
	public static function parse( $key ) {
		if ( ! is_string( $key ) || ! preg_match( self::KEY, $key, $match ) ) {
			return null;
		}
		return array(
			'owner'     => (int) $match[1],
			'extension' => $match[3],
		);
	}

	/**
	 * Existing private file for a key.
	 *
	 * @param string $key Private file key.
	 * @return string|null
	 */
	public static function path( $key ) {
		$directory = self::directory();
		if ( ! $directory || ! self::parse( $key ) ) {
			return null;
		}
		$path = $directory . $key;
		return ! is_link( $path ) && is_file( $path ) ? $path : null;
	}

	/**
	 * May the current user play this recording?
	 *
	 * @param string $key Private file key.
	 * @return bool
	 */
	public static function can_view( $key ) {
		$parsed = self::parse( $key );
		$user   = get_current_user_id();
		if ( ! $parsed || ! $user ) {
			return false;
		}
		$allowed = $parsed['owner'] === $user || current_user_can( 'manage_options' );
		if ( ! $allowed ) {
			foreach ( ResponseMediaStore::quizzes_with( $parsed['owner'], $key ) as $quiz_id ) {
				if ( GradingPolicy::can_grade( $quiz_id ) ) {
					$allowed = true;
					break;
				}
			}
		}
		/**
		 * Filters whether the current user may play a recorded quiz response.
		 *
		 * @param bool   $allowed Decision so far.
		 * @param string $key     Private file key.
		 * @param int    $owner   Learner who recorded it.
		 */
		return (bool) apply_filters( 'ohmylms_response_media_can_view', $allowed, $key, $parsed['owner'] );
	}

	/**
	 * Authorization result for a request: 200, 401, 403 or 404.
	 *
	 * @param mixed $key Requested key.
	 * @return int
	 */
	public static function status( $key ) {
		if ( ! self::parse( $key ) ) {
			return 404;
		}
		if ( ! is_user_logged_in() ) {
			return 401;
		}
		if ( ! self::can_view( $key ) ) {
			return 403;
		}
		return self::path( $key ) ? 200 : 404;
	}

	/** Admin-post handler: stream to an authorized viewer, otherwise a bare status. */
	public static function deliver() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only playback authorized against the signed-in user; media elements cannot send a nonce header.
		$key    = isset( $_GET['file'] ) && is_string( $_GET['file'] ) ? sanitize_file_name( wp_unslash( $_GET['file'] ) ) : '';
		$status = self::status( $key );
		if ( 200 !== $status ) {
			nocache_headers();
			header( 'X-Robots-Tag: noindex' );
			status_header( $status );
			header( 'Content-Type: text/plain; charset=utf-8' );
			echo esc_html( 401 === $status ? __( 'Sign in to play this recording.', 'ohmylms' ) : ( 403 === $status ? __( 'You cannot play this recording.', 'ohmylms' ) : __( 'Recording not found.', 'ohmylms' ) ) );
			exit;
		}
		$parsed = self::parse( $key );
		MediaStream::send( (string) self::path( $key ), self::MIME[ $parsed['extension'] ] );
	}

	/** Keep the hourly migration batch scheduled until every legacy answer is moved. */
	public static function schedule() {
		if ( 'done' !== get_option( self::CURSOR ) && ! wp_next_scheduled( self::HOOK ) && self::directory() ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'hourly', self::HOOK );
		}
	}

	/** Remove the batch on deactivation. */
	public static function unschedule() {
		wp_clear_scheduled_hook( self::HOOK );
	}

	/** Cron: one batch; stop scheduling once nothing is left. */
	public static function run_scheduled() {
		/** Filters whether existing public recordings are moved automatically. Default true. */
		if ( ! apply_filters( 'ohmylms_response_media_auto_migrate', true ) ) {
			return;
		}
		$result = self::migrate( self::BATCH );
		if ( 'ok' === $result['state'] && 0 === $result['rows'] ) {
			update_option( self::CURSOR, 'done', false );
			self::unschedule();
		}
	}

	/**
	 * Move public recordings referenced by stored answers into private storage and relink the answers.
	 *
	 * Files no answer links to stay where they are; `wp ohmylms response-media status` lists them. Missing files keep
	 * their old link. Running again is safe: moved files are reused by key.
	 *
	 * @param int      $limit   Answers per batch.
	 * @param bool     $dry_run Report without changing anything.
	 * @param int|null $after   Start after this answer ID; null continues from the saved cursor.
	 * @return array{state: string, rows: int, moved: int, relinked: int, missing: int, last: int}
	 */
	public static function migrate( $limit = self::BATCH, $dry_run = false, $after = null ) {
		$result    = array(
			'state'    => 'ok',
			'rows'     => 0,
			'moved'    => 0,
			'relinked' => 0,
			'missing'  => 0,
			'last'     => 0,
		);
		$directory = self::directory( ! $dry_run );
		if ( ! $directory && ! $dry_run ) {
			$result['state'] = 'unavailable';
			return $result;
		}
		$uploads = wp_get_upload_dir();
		$cursor  = get_option( self::CURSOR );
		$after   = null !== $after ? (int) $after : ( is_numeric( $cursor ) ? (int) $cursor : 0 );
		$rows    = ResponseMediaStore::legacy_answers( '/ohmylms-responses/', $after, $limit );
		$planned = array();
		foreach ( $rows as $row ) {
			++$result['rows'];
			$result['last'] = (int) $row['id'];
			$owner          = (int) $row['student_id'];
			$answer         = maybe_unserialize( $row['given_answer'] );
			$change         = false;
			$walk           = static function ( $value ) use ( &$walk, &$change, &$result, &$planned, $owner, $uploads, $directory, $dry_run ) {
				if ( is_array( $value ) ) {
					return array_map( $walk, $value );
				}
				if ( ! is_string( $value ) || $owner < 1 ) {
					return $value;
				}
				$base = trailingslashit( $uploads['baseurl'] ) . 'ohmylms-responses/';
				$path = wp_parse_url( $value, PHP_URL_PATH );
				if ( 0 !== strpos( set_url_scheme( $value, 'https' ), set_url_scheme( $base, 'https' ) ) || ! is_string( $path ) || ! preg_match( self::LEGACY, $path, $match ) ) {
					return $value;
				}
				$key    = $owner . '-' . $match[2] . '.' . $match[3];
				$public = trailingslashit( $uploads['basedir'] ) . 'ohmylms-responses/' . $match[1] . $match[2] . '.' . $match[3];
				$exists = isset( $planned[ $key ] ) || ( $directory && is_file( $directory . $key ) );
				if ( ! $exists && ( is_link( $public ) || ! is_file( $public ) ) ) {
					++$result['missing'];
					return $value;
				}
				if ( ! $exists ) {
					if ( ! $dry_run && ! self::move( $public, $directory . $key ) ) {
						++$result['missing'];
						return $value;
					}
					++$result['moved'];
					$planned[ $key ] = true;
				}
				$change = true;
				return self::url( $key );
			};
			$updated        = $walk( $answer );
			if ( $change ) {
				++$result['relinked'];
				if ( ! $dry_run ) {
					ResponseMediaStore::update_answer( (int) $row['id'], maybe_serialize( $updated ) );
				}
			}
			if ( ! $dry_run ) {
				update_option( self::CURSOR, (int) $row['id'], false );
			}
		}
		return $result;
	}

	/**
	 * Recordings still in the public uploads/ohmylms-responses folder (reported, never deleted here).
	 *
	 * @return string[] Paths relative to the uploads folder.
	 */
	public static function public_files() {
		$uploads = wp_get_upload_dir();
		$root    = trailingslashit( $uploads['basedir'] ) . 'ohmylms-responses';
		if ( ! is_dir( $root ) ) {
			return array();
		}
		$out = array();
		foreach ( new \RecursiveIteratorIterator( new \RecursiveDirectoryIterator( $root, \FilesystemIterator::SKIP_DOTS ) ) as $file ) {
			if ( $file->isFile() && preg_match( '/^[a-f0-9]{32}\.[a-z0-9]{3,4}$/D', $file->getFilename() ) ) {
				$out[] = 'ohmylms-responses/' . ltrim( str_replace( wp_normalize_path( $root ), '', wp_normalize_path( $file->getPathname() ) ), '/' );
			}
		}
		sort( $out );
		return $out;
	}

	/**
	 * Move a file, falling back to copy and delete across filesystems.
	 *
	 * @param string $from Source.
	 * @param string $to   Destination.
	 * @return bool
	 */
	private static function move( $from, $to ) {
		if ( @rename( $from, $to ) ) { // phpcs:ignore WordPress.WP.AlternativeFunctions.rename_rename, WordPress.PHP.NoSilencedErrors.Discouraged -- Moves a recording out of public uploads; falls back to copy across filesystems.
			return true;
		}
		if ( copy( $from, $to ) ) {
			wp_delete_file( $from );
			return ! is_file( $from );
		}
		return false;
	}
}
