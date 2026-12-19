import { useSelect } from '@wordpress/data';

/**
 * Read live settings so changing assessment type updates open editors before save.
 * @return {string[]|null} Allowed identifiers, or null outside formal exams.
 */
export function useExamTypes() {
	return useSelect( ( getStore ) => {
		const config = window.ohmylmsNativeLesson;
		if ( ! config?.examTypes ) {
			return null;
		}
		const rules =
			getStore( 'core/editor' )?.getEditedPostAttribute(
				'ohmylms_quiz'
			)?.assessment;
		if ( ( rules?.kind ?? config.profile?.id ) !== 'exam' ) {
			return null;
		}
		return config.examTypes;
	}, [] );
}
