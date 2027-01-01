import { attest } from "@ark/attest";
import type { INestApplicationContext } from "@nestjs/common";
import { describe, expect, expectTypeOf, it, vi } from "vite-plus/test";

import { getFrom, optional, resolveFrom, token } from "nestmore";

type Database = {
	readonly url: string;
};

class Logger {
	readonly name: string = "logger";
}

abstract class Storage {
	abstract read(): string;
}

const DB = token<Database>()("DB");
const PORT = token<number>()(Symbol("PORT"));
const PENDING = token<Promise<number>>()("PENDING");
const LOGGER = token<{ readonly level: number }>()(Logger);

// The parts of a `registerAs` result that nestmore reads.
const dbConfig = Object.assign(async () => ({ host: "localhost" }), {
	KEY: "CONFIGURATION(db)",
	asProvider: () => ({}),
});

const get = vi.fn<(...args: ReadonlyArray<unknown>) => unknown>();
const resolve = vi.fn<(...args: ReadonlyArray<unknown>) => Promise<unknown>>();
// NestJS declares the same overloads on ModuleRef. The compat packages check the real one.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const moduleRef = { get, resolve } as unknown as INestApplicationContext;

describe("getFrom", () => {
	it("passes the key and the options to NestJS", () => {
		const options = { strict: false };
		get.mockReturnValueOnce("value");

		expect(getFrom(moduleRef, DB, options)).toBe("value");
		expect(get).toHaveBeenLastCalledWith("DB", options);
		expect(get.mock.lastCall?.[1]).toBe(options);

		getFrom(moduleRef, dbConfig);
		expect(get).toHaveBeenLastCalledWith("CONFIGURATION(db)", undefined);
	});

	it("types the value from the token", () => {
		expectTypeOf(getFrom(moduleRef, DB)).toEqualTypeOf<Database>();
		expectTypeOf(getFrom(moduleRef, PORT, { strict: false })).toEqualTypeOf<number>();
		expectTypeOf(getFrom(moduleRef, Logger)).toEqualTypeOf<Logger>();
		expectTypeOf(getFrom(moduleRef, Storage)).toEqualTypeOf<Storage>();
		expectTypeOf(getFrom(moduleRef, LOGGER)).toEqualTypeOf<{ readonly level: number }>();
		expectTypeOf(getFrom(moduleRef, dbConfig)).toEqualTypeOf<{ host: string }>();
	});

	it("types an untyped key as unknown", () => {
		expectTypeOf(getFrom(moduleRef, "PLAIN")).toEqualTypeOf<unknown>();
		expectTypeOf(getFrom(moduleRef, Symbol("PLAIN"))).toEqualTypeOf<unknown>();
		expectTypeOf(getFrom(moduleRef, "PLAIN", { each: true })).toEqualTypeOf<Array<unknown>>();

		// @ts-expect-error The value of a plain string is unknown.
		const port: number = getFrom(moduleRef, "PORT");
		// @ts-expect-error A type argument cannot replace the token's type.
		getFrom<Database>(moduleRef, "DB");
		expect(port).toBeUndefined();
	});

	it("returns an array only when each is true", () => {
		const each: boolean = Math.random() > 0.5;
		const maybeEach: { each?: true } = {};

		expectTypeOf(getFrom(moduleRef, DB, { each: true })).toEqualTypeOf<Array<Database>>();
		expectTypeOf(getFrom(moduleRef, DB, { each: false })).toEqualTypeOf<Database>();
		expectTypeOf(getFrom(moduleRef, DB, { each: undefined })).toEqualTypeOf<Database>();
		expectTypeOf(getFrom(moduleRef, DB, { each })).toEqualTypeOf<Database | Array<Database>>();
		expectTypeOf(getFrom(moduleRef, DB, maybeEach)).toEqualTypeOf<Database | Array<Database>>();
	});

	it("types a promise value as the promise or its result", () => {
		const each: boolean = Math.random() > 0.5;
		type Stored = Promise<number> | number;

		expectTypeOf(getFrom(moduleRef, PENDING)).toEqualTypeOf<Stored>();
		expectTypeOf(getFrom(moduleRef, PENDING, { each: true })).toEqualTypeOf<Array<Stored>>();
		expectTypeOf(getFrom(moduleRef, PENDING, { each })).toEqualTypeOf<Stored | Array<Stored>>();
	});

	it("rejects an object with another kind of get", () => {
		// The parts of ConfigService from `@nestjs/config` that could be mistaken for a source.
		const configService = { get: (path: string, _defaultValue?: unknown): unknown => path };

		// @ts-expect-error ConfigService looks up paths, not tokens.
		getFrom(configService, DB);
		// @ts-expect-error A Map is not a ModuleRef.
		expect(getFrom(new Map<string, string>(), DB)).toBeUndefined();
	});

	it("rejects a wrong type, key, or option", () => {
		// @ts-expect-error A Database is not a number.
		const wrong: number = getFrom(moduleRef, DB);
		// @ts-expect-error NestJS looks up a token, not a factory dependency.
		getFrom(moduleRef, optional(DB));
		// @ts-expect-error The option is named strict.
		getFrom(moduleRef, DB, { strickt: false });
		expect(wrong).toBeUndefined();
	});
});

describe("resolveFrom", () => {
	it("passes the key, the context, and the options to NestJS", async () => {
		const contextId = { id: 1 };
		const options = { strict: false };
		resolve.mockResolvedValueOnce("value");

		await expect(resolveFrom(moduleRef, dbConfig, contextId, options)).resolves.toBe("value");
		expect(resolve).toHaveBeenLastCalledWith("CONFIGURATION(db)", contextId, options);
		expect(resolve.mock.lastCall?.[1]).toBe(contextId);
	});

	it("types the value from the token", () => {
		const contextId = { id: 1 };
		const each: boolean = Math.random() > 0.5;

		expectTypeOf(resolveFrom(moduleRef, DB)).toEqualTypeOf<Promise<Database>>();
		expectTypeOf(resolveFrom(moduleRef, Logger, contextId)).toEqualTypeOf<Promise<Logger>>();
		expectTypeOf(resolveFrom(moduleRef, dbConfig)).toEqualTypeOf<Promise<{ host: string }>>();
		expectTypeOf(resolveFrom(moduleRef, "PLAIN")).toEqualTypeOf<Promise<unknown>>();
		expectTypeOf(resolveFrom(moduleRef, DB, undefined, { each: true })).toEqualTypeOf<
			Promise<Array<Database>>
		>();
		expectTypeOf(resolveFrom(moduleRef, DB, contextId, { each })).toEqualTypeOf<
			Promise<Database | Array<Database>>
		>();
	});

	it("unwraps a value that is a promise", () => {
		const each: boolean = Math.random() > 0.5;

		expectTypeOf(resolveFrom(moduleRef, PENDING)).toEqualTypeOf<Promise<number>>();
		expectTypeOf(resolveFrom(moduleRef, PENDING, undefined, { each: true })).toEqualTypeOf<
			Promise<Array<number>>
		>();
		expectTypeOf(resolveFrom(moduleRef, PENDING, undefined, { each })).toEqualTypeOf<
			Promise<number | Array<number>>
		>();
	});

	it("rejects a wrong type or context", () => {
		// @ts-expect-error The value is a promise.
		const db: Database = resolveFrom(moduleRef, DB);
		// @ts-expect-error The context comes before the options.
		void resolveFrom(moduleRef, DB, { strict: false });
		expect(db).toBeUndefined();
	});
});

describe("type cost", () => {
	it("gets a value", () => {
		attest.instantiations([39, "instantiations"]);

		return () => getFrom(moduleRef, DB);
	});

	it("gets the values of every module", () => {
		attest.instantiations([41, "instantiations"]);

		return () => getFrom(moduleRef, DB, { each: true });
	});

	it("resolves a value", () => {
		attest.instantiations([38, "instantiations"]);

		return () => resolveFrom(moduleRef, DB);
	});
});
