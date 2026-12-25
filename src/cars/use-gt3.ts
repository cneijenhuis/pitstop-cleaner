/* For tests, to be imported first: everything loaded after it is for the GT3, whose packed body is read from the disk. */
import { readFileSync } from 'node:fs';
import { keepGt3 } from '../scene/gt3/data.ts';
import { useShape } from './current.ts';
import { GT3 } from './gt3.ts';

export const GT3_BODY = new URL('../scene/gt3/body.bin', import.meta.url);
const { buffer, byteOffset, byteLength } = readFileSync(GT3_BODY);
keepGt3(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer);
useShape(GT3);
