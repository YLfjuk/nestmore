import { describe, expect, it } from "vite-plus/test";

import * as nestype from "nestype";

describe("nestype package", () => {
	it("resolves its own entry point through the development source condition", () => {
		expect(nestype).toBeTypeOf("object");
	});
});
