import assert from "node:assert/strict";
import { cobrarComplementos } from "../complementos";

const c = (precoExtra: number, premium = false) => ({ precoExtra, premium });

assert.deepEqual(cobrarComplementos([c(2), c(3), c(2)], 2), [0, 0, 2]);
assert.deepEqual(cobrarComplementos([c(5, true), c(2)], 3), [5, 0]);
assert.deepEqual(cobrarComplementos([c(2)], 0), [2]);
assert.deepEqual(cobrarComplementos([], 3), []);
console.log("complementos: ok");
