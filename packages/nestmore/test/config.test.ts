import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import { z } from "zod";

import { type TokenValue } from "nestmore";
import {
	type ConfigPath,
	type ConfigShape,
	ConfigValidationError,
	type TypedConfigService,
	validated,
} from "nestmore/config";

const schema = z.object({
	host: z.string(),
	port: z.coerce.number(),
	pool: z.object({ max: z.number().optional() }).optional(),
});

// The parts of a `registerAs` result that nestmore reads.
const namespace = <T>(key: string, factory: () => Promise<T>) =>
	Object.assign(factory, { KEY: `CONFIGURATION(${key})`, asProvider: () => ({}) });

describe("validated", () => {
	it("resolves to the schema output", async () => {
		const load = validated(schema, () => ({ host: "localhost", port: "5432" }));

		await expect(load()).resolves.toEqual({ host: "localhost", port: 5432 });
		expectTypeOf(load).returns.resolves.toEqualTypeOf<z.output<typeof schema>>();
	});

	it("rejects with every issue", async () => {
		// @ts-expect-error The schema input requires a string host.
		const load = validated(schema, () => ({ host: 1, port: "five" }));

		const error = await load().catch((caught: unknown) => caught);
		if (!(error instanceof ConfigValidationError)) throw error;
		expect(error.issues).toHaveLength(2);
		expect(error.message).toMatch(/^Invalid config:\n- host: /);
	});
});

const dbConfig = namespace(
	"db",
	validated(schema, () => ({ host: "", port: "" })),
);
type AppConfig = ConfigShape<{ db: typeof dbConfig }>;
declare const config: TypedConfigService<AppConfig>;

describe("config types", () => {
	it("reads a namespace's validated value", () => {
		expectTypeOf<TokenValue<typeof dbConfig>>().toEqualTypeOf<z.output<typeof schema>>();
	});

	it("lists the dot paths of the config", () => {
		expectTypeOf<ConfigPath<AppConfig>>().toEqualTypeOf<
			"db" | "db.host" | "db.port" | "db.pool" | "db.pool.max"
		>();
	});

	it("types values by dot path", () => {
		expectTypeOf<ReturnType<typeof config.get<"db.port">>>().toEqualTypeOf<number>();
		expectTypeOf<ReturnType<typeof config.get<"db.pool.max">>>().toEqualTypeOf<
			number | undefined
		>();
		expectTypeOf<ReturnType<typeof config.getOrThrow<"db.pool">>>().toEqualTypeOf<{
			max?: number | undefined;
		}>();
		expectTypeOf<"db.user">().not.toExtend<ConfigPath<AppConfig>>();
	});
});
