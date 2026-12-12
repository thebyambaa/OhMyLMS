<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Additive, independently versioned schema for the learner journal.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

defined( 'ABSPATH' ) || exit;

/**
 * Journal posts, their media and an audit row for every status change.
 *
 * Separate from quiz drafts, skill evidence and question-bank workflow: nothing here counts toward
 * grades, mastery, practice or assigned coursework. The one exception is opt-in: a prompt a teacher marks
 * Graded appears in the class Progress book as a separate "Journal tasks" group (see Grades), still outside
 * every course total and weight.
 */
final class Schema {

	const VERSION = '8';
	const OPTION  = 'ohmylms_journal_schema';

	/**
	 * Prefixed table name.
	 *
	 * @param string $name Table key: posts, assets, prompts, events, reactions, comments or folders.
	 * @return string
	 */
	public static function table( $name ) {
		global $wpdb;
		return $wpdb->prefix . 'ohmylms_journal_' . $name;
	}

	/**
	 * Whether the feature is on and its tables are installed.
	 *
	 * @return bool
	 */
	public static function enabled() {
		return ( ! defined( 'OHMYLMS_JOURNAL_ENABLED' ) || OHMYLMS_JOURNAL_ENABLED ) && get_option( self::OPTION ) === self::VERSION;
	}

	/** Create or upgrade tables; repeatable and additive. */
	public static function install() {
		if ( get_option( self::OPTION ) === self::VERSION ) {
			return;
		}
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		$definitions = array(
			'posts'     => "student_id bigint unsigned NOT NULL, class_id bigint unsigned NOT NULL DEFAULT 0, school_id bigint unsigned NOT NULL DEFAULT 0, author_id bigint unsigned NOT NULL, source varchar(20) NOT NULL DEFAULT 'spontaneous', status varchar(20) NOT NULL DEFAULT 'draft', visibility varchar(30) NOT NULL DEFAULT 'teacher_only', caption varchar(500) NOT NULL DEFAULT '', skill_id bigint unsigned NOT NULL DEFAULT 0, review_comment text NULL, created_at datetime NOT NULL, updated_at datetime NOT NULL, submitted_at datetime NULL, reviewed_by bigint unsigned NOT NULL DEFAULT 0, reviewed_at datetime NULL, prompt_id bigint unsigned NOT NULL DEFAULT 0, rubric longtext NULL, rubric_scores longtext NULL, score decimal(10,4) NULL, score_max decimal(10,4) NULL, folder_id bigint unsigned NOT NULL DEFAULT 0, highlight tinyint unsigned NOT NULL DEFAULT 0, KEY prompt (prompt_id), KEY student_highlight (student_id,highlight), KEY student_status (student_id,status), KEY class_status (class_id,status,submitted_at), KEY school_student (school_id,student_id,status)",
			'assets'    => "post_id bigint unsigned NOT NULL DEFAULT 0, owner_id bigint unsigned NOT NULL, kind varchar(20) NOT NULL, file_key varchar(64) NOT NULL DEFAULT '', mime varchar(100) NOT NULL DEFAULT '', bytes bigint unsigned NOT NULL DEFAULT 0, duration int unsigned NOT NULL DEFAULT 0, draw_json longtext NULL, body text NULL, alt_text varchar(300) NOT NULL DEFAULT '', position smallint unsigned NOT NULL DEFAULT 0, prompt_id bigint unsigned NOT NULL DEFAULT 0, role varchar(10) NOT NULL DEFAULT '', created_at datetime NOT NULL, KEY post (post_id,position), KEY owner (owner_id,post_id)",
			'prompts'   => "class_id bigint unsigned NOT NULL, school_id bigint unsigned NOT NULL DEFAULT 0, author_id bigint unsigned NOT NULL, title varchar(190) NOT NULL, instructions text NULL, kinds varchar(100) NOT NULL DEFAULT '', status varchar(20) NOT NULL DEFAULT 'active', created_at datetime NOT NULL, updated_at datetime NOT NULL, rubric longtext NULL, instruction_kind varchar(10) NOT NULL DEFAULT '', instruction_asset_id bigint unsigned NOT NULL DEFAULT 0, instruction_captions_id bigint unsigned NOT NULL DEFAULT 0, instruction_transcript text NULL, graded tinyint unsigned NOT NULL DEFAULT 0, KEY class_status (class_id,status)",
			'events'    => 'post_id bigint unsigned NOT NULL, actor_id bigint unsigned NOT NULL, action varchar(30) NOT NULL, note text NULL, created_at datetime NOT NULL, KEY post_time (post_id,created_at)',
			'reactions' => 'post_id bigint unsigned NOT NULL, user_id bigint unsigned NOT NULL, kind varchar(20) NOT NULL, created_at datetime NOT NULL, UNIQUE KEY post_user (post_id,user_id)',
			'folders'   => 'student_id bigint unsigned NOT NULL, name varchar(60) NOT NULL, created_at datetime NOT NULL, KEY student (student_id)',
			'comments'  => "post_id bigint unsigned NOT NULL, author_id bigint unsigned NOT NULL, kind varchar(10) NOT NULL DEFAULT 'text', body text NULL, file_key varchar(64) NOT NULL DEFAULT '', mime varchar(100) NOT NULL DEFAULT '', bytes bigint unsigned NOT NULL DEFAULT 0, status varchar(20) NOT NULL DEFAULT 'pending', reviewed_by bigint unsigned NOT NULL DEFAULT 0, reviewed_at datetime NULL, created_at datetime NOT NULL, KEY post_status (post_id,status,created_at), KEY status_time (status,created_at), KEY author (author_id,status)",
		);
		foreach ( $definitions as $name => $definition ) {
			$table   = self::table( $name );
			$columns = str_replace( ', ', ",\n", $definition );
			dbDelta( "CREATE TABLE $table (\n id bigint unsigned NOT NULL AUTO_INCREMENT,\n $columns,\n PRIMARY KEY  (id)\n) ENGINE=InnoDB " . $wpdb->get_charset_collate() . ';' );
			if ( $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $table ) ) ) !== $table ) { // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Install-time table check.
				return;
			}
		}
		update_option( self::OPTION, self::VERSION, false );
	}
}
