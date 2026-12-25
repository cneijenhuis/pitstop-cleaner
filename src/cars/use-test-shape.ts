/* For tests, to be imported first: everything loaded after it is for the class that only tests know. */
import { useShape } from './current.ts';
import { TEST_SHAPE } from './test-shape.ts';

useShape(TEST_SHAPE);
