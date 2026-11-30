<?php // phpcs:ignore WordPress.Files.FileName -- Preserve the Composer PSR-4 class/file mapping.
/**
 * Pure journal rules: kinds, status transitions, drawings and file signatures.
 *
 * @package OhMyLMS
 */

namespace OhMyLMS\Journal;

defined( 'ABSPATH' ) || exit;

/** No WordPress or database calls, so the rules are unit-testable on their own. */
final class Rules {

	/** One media type per post in Phase 1. */
	const KINDS = array( 'photo', 'draw', 'audio', 'video', 'note' );

	/** Kinds stored as a private file. */
	const FILE_KINDS = array( 'photo', 'audio', 'video' );

	const STATUSES = array( 'draft', 'submitted', 'approved', 'sent_back' );

	/** Status each action may start from. */
	const FROM = array(
		'edit'      => array( 'draft', 'sent_back' ),
		'submit'    => array( 'draft', 'sent_back' ),
		'approve'   => array( 'submitted' ),
		'send_back' => array( 'submitted' ),
		'delete'    => array( 'draft' ),
	);

	/** Status each action leaves; edit and delete keep or remove the post. */
	const TO = array(
		'submit'    => 'submitted',
		'approve'   => 'approved',
		'send_back' => 'sent_back',
	);

	const CAPTION_MAX = 500;
	const COMMENT_MAX = 1000;
	const NOTE_MAX    = 5000;
	const ALT_MAX     = 300;
	const MAX_POINTS  = 5000;
	const MAX_ITEMS   = 6;
	const TITLE_MAX   = 120;
	const PROMPT_MAX  = 2000;

	/** Image signatures for photos; nothing else is accepted as a photo. */
	const IMAGE_MIME = array(
		'jpg'  => 'image/jpeg',
		'png'  => 'image/png',
		'webp' => 'image/webp',
	);

	/**
	 * Whether an action is allowed from a status.
	 *
	 * @param string $status Current status.
	 * @param string $action edit, submit, approve, send_back or delete.
	 * @return bool
	 */
	public static function allows( $status, $action ) {
		return isset( self::FROM[ $action ] ) && in_array( $status, self::FROM[ $action ], true );
	}

	/**
	 * Status after an action, or the current one when the action keeps it.
	 *
	 * @param string $status Current status.
	 * @param string $action Action.
	 * @return string
	 */
	public static function next( $status, $action ) {
		return self::TO[ $action ] ?? $status;
	}

	/**
	 * Visibility for a status: only approved work reaches the family.
	 *
	 * @param string $status Status.
	 * @return string
	 */
	public static function visibility( $status ) {
		return 'approved' === $status ? 'student_and_family' : 'teacher_only';
	}

	/**
	 * A caption as stored: one trimmed line of plain text, or '' when missing or too long.
	 *
	 * @param mixed $value Raw text, already stripped of tags.
	 * @return string
	 */
	public static function caption( $value ) {
		$value = is_string( $value ) ? trim( preg_replace( '/\s+/u', ' ', $value ) ) : '';
		return '' !== $value && self::length( $value ) <= self::CAPTION_MAX ? $value : '';
	}

	/**
	 * A one-line title as stored, or '' when missing or longer than the limit.
	 *
	 * @param mixed $value Raw text, already stripped of tags.
	 * @param int   $max   Character limit.
	 * @return string
	 */
	public static function line( $value, $max ) {
		$value = is_string( $value ) ? trim( preg_replace( '/\s+/u', ' ', $value ) ) : '';
		return '' !== $value && self::length( $value ) <= (int) $max ? $value : '';
	}

	/**
	 * Allowed response tools of a prompt: known kinds only, in a fixed order, without duplicates.
	 * More than one kind is Student Choice: the learner picks how to respond.
	 *
	 * @param mixed $kinds Array or comma-separated list.
	 * @return string[]
	 */
	public static function kinds( $kinds ) {
		$list = is_array( $kinds ) ? $kinds : explode( ',', (string) $kinds );
		$list = array_map( 'strval', $list );
		return array_values( array_intersect( self::KINDS, array_map( 'trim', $list ) ) );
	}

	/**
	 * Whether every item kind of a post is allowed, and the post has between one and MAX_ITEMS items.
	 *
	 * @param string[] $item_kinds Kinds of the post's items, in order.
	 * @param string[] $allowed    Allowed kinds; empty allows every kind.
	 * @return bool
	 */
	public static function items_allowed( array $item_kinds, array $allowed = array() ) {
		if ( ! $item_kinds || count( $item_kinds ) > self::MAX_ITEMS ) {
			return false;
		}
		$allowed = $allowed ? $allowed : self::KINDS;
		foreach ( $item_kinds as $kind ) {
			if ( ! in_array( $kind, $allowed, true ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Character length, multibyte-aware when mbstring is present.
	 *
	 * @param string $value Text.
	 * @return int
	 */
	public static function length( $value ) {
		return function_exists( 'mb_strlen' ) ? mb_strlen( $value, 'UTF-8' ) : strlen( $value );
	}

	/**
	 * Normalize a drawing from the draw widget: at most 5000 points in a 0–100 square.
	 *
	 * @param mixed $json JSON array of {x, y, start?}.
	 * @return array|null Points, or null when the drawing is empty or invalid.
	 */
	public static function points( $json ) {
		$raw = is_string( $json ) ? json_decode( $json, true ) : ( is_array( $json ) ? $json : null );
		if ( ! is_array( $raw ) || ! $raw || count( $raw ) > self::MAX_POINTS ) {
			return null;
		}
		$out = array();
		foreach ( array_values( $raw ) as $index => $point ) {
			if ( ! is_array( $point ) || ! isset( $point['x'], $point['y'] ) || ! is_numeric( $point['x'] ) || ! is_numeric( $point['y'] ) ) {
				return null;
			}
			$out[] = array(
				'x'     => round( max( 0, min( 100, (float) $point['x'] ) ), 2 ),
				'y'     => round( max( 0, min( 100, (float) $point['y'] ) ), 2 ),
				'start' => 0 === $index || ! empty( $point['start'] ),
			);
		}
		return $out;
	}

	/**
	 * SVG path data for a 0–100 viewBox. Built from numbers only, so it is safe in an attribute.
	 *
	 * @param array $points Normalized points.
	 * @return string
	 */
	public static function svg_path( array $points ) {
		$parts = array();
		foreach ( $points as $point ) {
			$parts[] = ( ! empty( $point['start'] ) ? 'M' : 'L' ) . self::number( $point['x'] ) . ' ' . self::number( $point['y'] );
		}
		return implode( ' ', $parts );
	}

	/**
	 * A short decimal for path data.
	 *
	 * @param float $value Number.
	 * @return string
	 */
	private static function number( $value ) {
		$text = rtrim( rtrim( number_format( (float) $value, 2, '.', '' ), '0' ), '.' );
		return '' === $text || '-0' === $text ? '0' : $text;
	}

	/**
	 * Image type from the first bytes of a file.
	 *
	 * @param string $head At least 12 bytes.
	 * @return string jpg, png, webp, or '' when it is not one of them.
	 */
	public static function image_type( $head ) {
		if ( 0 === strpos( $head, "\xFF\xD8\xFF" ) ) {
			return 'jpg';
		}
		if ( 0 === strpos( $head, "\x89PNG\r\n\x1A\n" ) ) {
			return 'png';
		}
		if ( 0 === strpos( $head, 'RIFF' ) && 'WEBP' === substr( $head, 8, 4 ) ) {
			return 'webp';
		}
		return '';
	}

	/**
	 * Byte range for a Range header against a file size.
	 *
	 * @param string $header Range header value, or ''.
	 * @param int    $size   File size in bytes.
	 * @return array|null [start, end] inclusive, or null to send the whole file.
	 */
	public static function range( $header, $size ) {
		if ( ! is_string( $header ) || ! preg_match( '/^bytes=(\d*)-(\d*)$/D', trim( $header ), $match ) || $size < 1 ) {
			return null;
		}
		if ( '' === $match[1] && '' === $match[2] ) {
			return null;
		}
		if ( '' === $match[1] ) {
			$start = max( 0, $size - (int) $match[2] );
			$end   = $size - 1;
		} else {
			$start = (int) $match[1];
			$end   = '' === $match[2] ? $size - 1 : min( $size - 1, (int) $match[2] );
		}
		return $start <= $end && $start < $size ? array( $start, $end ) : null;
	}
}
