import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';

// `findBy*` and `waitFor` give up after one second by default, which a shared CI runner can exceed while
// lazy chunks load. Passing tests return as soon as the element appears, so a longer limit costs nothing.
configure( { asyncUtilTimeout: 8000 } );
