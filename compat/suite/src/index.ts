// Runs the same checks against the NestJS version of each compat package. The
// package passes in its own NestJS and test modules, so every check resolves
// providers with that version and reports to that package's test runner.
import type { StandardSchemaV1 } from "@standard-schema/spec";
import type * as Vitest from "vite-plus/test";

import * as nestmore from "nestmore";
import * as nestmoreConfig from "nestmore/config";
import * as nestmoreHttp from "nestmore/http";

const { factory, getFrom, InjectToken, optional, provide, resolveFrom, token } = nestmore;
const { ConfigValidationError, validated } = nestmoreConfig;
const { ValidBody, ValidParam, ValidQuery } = nestmoreHttp;

type Key = string | symbol | (abstract new (...args: never) => unknown);

type RootModule = {
	readonly module: new () => unknown;
	readonly imports?: Array<object>;
	readonly providers?: Array<object>;
};

type LookupSource = Parameters<typeof nestmore.getFrom>[0] &
	Parameters<typeof nestmore.resolveFrom>[0];

type Scope = NonNullable<nestmore.ProviderScope["scope"]>;

type ApplicationContext = LookupSource & {
	get(token: Key, options?: { readonly strict: boolean }): unknown;
	close(): Promise<void>;
};

type HttpApplication = {
	listen(port: number): Promise<unknown>;
	getUrl(): Promise<string>;
	close(): Promise<void>;
};

type ModuleImport = NonNullable<nestmore.AsyncFactoryOptions<unknown, []>["imports"]>[number];

type ConfigFactory = () => Promise<Record<string, unknown>>;

// Methods, so each NestJS version's wider signatures fit.
type CompatModules = {
	readonly vitest: Pick<typeof Vitest, "describe" | "expect" | "it">;
	readonly NestFactory: {
		createApplicationContext(
			module: never,
			options: { readonly logger: false; readonly abortOnError: false },
		): Promise<ApplicationContext>;
		create(
			module: never,
			options: { readonly logger: false; readonly abortOnError: false },
		): Promise<HttpApplication>;
	};
	readonly ModuleRef: abstract new (...args: never) => LookupSource;
	readonly Scope: { readonly REQUEST: Scope; readonly TRANSIENT: Scope };
	Controller(path: string): ClassDecorator;
	Post(path: string): MethodDecorator;
	readonly ConfigurableModuleBuilder: new () => {
		build(): {
			readonly ConfigurableModuleClass: { registerAsync(options: object): object };
			readonly MODULE_OPTIONS_TOKEN: string | symbol;
		};
	};
	readonly ConfigModule: {
		forFeature(config: ConfigFactory): Promise<object> | object;
		forRoot(options: {
			readonly isGlobal: boolean;
			readonly ignoreEnvFile: boolean;
			readonly load: Array<ConfigFactory>;
		}): object;
	};
	readonly ConfigService: abstract new (...args: never) => unknown;
	registerAs<T extends Record<string, unknown>>(
		token: string,
		factory: () => Promise<T>,
	): nestmore.ConfigNamespace<T> & (() => Promise<T>);
	/** Loads a package through its CommonJS entry point. */
	requireCommonJs(id: string): Record<string, unknown>;
};

type Database = {
	readonly url: string;
	readonly replicas: number | undefined;
};

class Logger {
	readonly name: string = "logger";
}

class Metrics {
	readonly count: number = 0;
}

class Repository {
	readonly db: Database;
	readonly port: number;

	constructor(db: Database, port: number) {
		this.db = db;
		this.port = port;
	}
}

// NestJS identifies the root module by its class.
// oxlint-disable-next-line typescript/no-extraneous-class
class AppModule {}

// oxlint-disable-next-line typescript/no-extraneous-class
class FeatureModule {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

// A minimal Standard Schema that turns a port string into a number.
const DbSchema: StandardSchemaV1<
	{ readonly host: string; readonly port: string },
	{ readonly host: string; readonly port: number; readonly replicas?: number }
> = {
	"~standard": {
		version: 1,
		vendor: "compat",
		validate: (value) => {
			const host = isRecord(value) ? value["host"] : undefined;
			const port = Number(isRecord(value) ? value["port"] : undefined);

			return typeof host === "string" && Number.isInteger(port)
				? { value: { host, port } }
				: { issues: [{ message: "Expected a host and an integer port", path: ["port"] }] };
		},
	},
};

const NumberSchema: StandardSchemaV1<string, number> = {
	"~standard": {
		version: 1,
		vendor: "compat",
		validate: (value) =>
			Number.isNaN(Number(value))
				? { issues: [{ message: "Expected a number" }] }
				: { value: Number(value) },
	},
};

const DB = token<Database>()("DB");
const DB_OPTIONS = token<{ readonly host: string; readonly port: number }>()("DB_OPTIONS");
const DB_URL = token<string>()("DB_URL");
const PRIMARY_DB = token<Database>()(Symbol("PRIMARY_DB"));
const MISSING = token<number>()("MISSING");
const PORT = token<number>()("PORT");
const REPLICAS = token<number>()("REPLICAS");
const PENDING = token<Promise<number>>()("PENDING");
const SESSION = token<{ readonly id: symbol }>()("SESSION");

const session = (scope: Scope) =>
	provide(SESSION, { scope, useFactory: () => ({ id: Symbol("session") }) });

const keys = (module: object) => new Set(Object.keys(module));

export const defineCompatSuite = (modules: CompatModules) => {
	const { describe, expect, it } = modules.vitest;
	const { NestFactory, ConfigModule, ConfigService } = modules;
	const createContext = async (metadata: Omit<RootModule, "module">) =>
		NestFactory.createApplicationContext(
			// The root module matches each version's DynamicModule type, which the suite
			// does not import.
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			{ module: AppModule, ...metadata } as RootModule as never,
			{ logger: false, abortOnError: false },
		);

	const loadDbConfig = (port: string) =>
		modules.registerAs(
			"db",
			validated(DbSchema, () => ({ host: "localhost", port })),
		);

	describe("providers", () => {
		it("injects factory dependencies in inject order", async () => {
			const context = await createContext({
				providers: [
					provide(DB_URL, { useValue: "postgres://localhost" }),
					provide(Logger, { useClass: Logger }),
					provide(DB, {
						inject: [DB_URL, Logger, optional(MISSING), optional(Metrics)],
						useFactory: (url, logger, replicas, metrics) => {
							expect(logger).toBeInstanceOf(Logger);
							expect(metrics).toBeUndefined();

							return { url, replicas };
						},
					}),
					provide(PRIMARY_DB, { useExisting: DB }),
				],
			});

			expect(context.get(DB)).toEqual({ url: "postgres://localhost", replicas: undefined });
			expect(context.get(PRIMARY_DB)).toBe(context.get(DB));
			await context.close();
		});

		it("awaits async factories", async () => {
			const context = await createContext({
				providers: [
					provide(DB, { useFactory: async () => ({ url: "async", replicas: 2 }) }),
				],
			});

			expect(context.get(DB)).toEqual({ url: "async", replicas: 2 });
			await context.close();
		});
	});

	describe("InjectToken", () => {
		it("injects constructor parameters", async () => {
			// Called as functions, because the suite does not compile decorators.
			InjectToken(DB)(Repository, undefined, 0);
			InjectToken(PORT)(Repository, undefined, 1);

			const context = await createContext({
				providers: [
					Repository,
					provide(DB, { useValue: { url: "db", replicas: undefined } }),
					provide(PORT, { useValue: 5432 }),
				],
			});

			expect(context.get(Repository)).toEqual({
				db: { url: "db", replicas: undefined },
				port: 5432,
			});
			await context.close();
		});
	});

	describe("getFrom and resolveFrom", () => {
		const { ModuleRef, Scope } = modules;
		const MODULE_REF = token<LookupSource>()("MODULE_REF");

		const createModuleRef = async (metadata: Omit<RootModule, "module">) => {
			const context = await createContext({
				...metadata,
				providers: [
					...(metadata.providers ?? []),
					provide(MODULE_REF, { inject: [ModuleRef], useFactory: (ref) => ref }),
				],
			});

			return { context, moduleRef: getFrom(context, MODULE_REF) };
		};

		it("gets tokens, classes, and config namespaces", async () => {
			const dbConfig = loadDbConfig("5432");
			const { context, moduleRef } = await createModuleRef({
				imports: [
					ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [dbConfig] }),
				],
				providers: [Logger, provide(PORT, { useValue: 1 })],
			});

			expect(getFrom(moduleRef, PORT).toFixed(1)).toBe("1.0");
			expect(getFrom(moduleRef, Logger).name).toBe("logger");
			expect(getFrom(moduleRef, dbConfig, { strict: false }).port).toBe(5432);
			expect(getFrom(context, dbConfig).port).toBe(5432);
			await expect(
				resolveFrom(moduleRef, dbConfig, undefined, { strict: false }),
			).resolves.toEqual({ host: "localhost", port: 5432 });
			await context.close();
		});

		it("keeps the default of strict and the errors of NestJS", async () => {
			const { context, moduleRef } = await createModuleRef({
				imports: [{ module: FeatureModule, providers: [provide(PORT, { useValue: 1 })] }],
			});

			expect(() => getFrom(moduleRef, PORT)).toThrow(/could not find PORT/);
			expect(getFrom(moduleRef, PORT, { strict: false })).toBe(1);
			expect(getFrom(context, PORT)).toBe(1);
			expect(() => getFrom(context, PORT, { strict: true })).toThrow(/could not find PORT/);
			expect(() => getFrom(moduleRef, MISSING, { each: true })).toThrow(
				/could not find MISSING/,
			);
			await expect(resolveFrom(moduleRef, PORT)).rejects.toThrow(/could not find PORT/);
			await expect(resolveFrom(context, PORT)).resolves.toBe(1);
			await context.close();
		});

		it("returns the values of every module with each", async () => {
			const { context, moduleRef } = await createModuleRef({
				imports: [
					{
						module: FeatureModule,
						providers: [provide(PORT, { useValue: 1 }), session(Scope.TRANSIENT)],
					},
				],
				providers: [provide(PORT, { useValue: 2 }), session(Scope.TRANSIENT)],
			});
			const ports = getFrom(moduleRef, PORT, { each: true });
			const sessions = await resolveFrom(moduleRef, SESSION, undefined, { each: true });

			expect(new Set(ports)).toEqual(new Set([1, 2]));
			expect(new Set(sessions.map(({ id }) => id)).size).toBe(2);
			await context.close();
		});

		it("resolves a promise value to its result", async () => {
			const { context, moduleRef } = await createModuleRef({
				providers: [provide(PENDING, { useValue: Promise.resolve(5) })],
			});
			const values = await resolveFrom(moduleRef, PENDING, undefined, { each: true });

			expect(values.map((value) => value.toFixed(1))).toEqual(["5.0"]);
			await expect(
				resolveFrom(moduleRef, PENDING).then((value) => value.toFixed(1)),
			).resolves.toBe("5.0");
			await context.close();
		});

		it("gets a promise value until NestJS injects it", async () => {
			const pending = provide(PENDING, { useValue: Promise.resolve(5) });
			const unused = await createModuleRef({ providers: [pending] });
			const injected = await createModuleRef({
				providers: [
					pending,
					provide(PORT, { inject: [PENDING], useFactory: (value) => value }),
				],
			});
			const fromFactory = await createModuleRef({
				providers: [provide(PENDING, { useFactory: () => Promise.resolve(5) })],
			});

			expect(getFrom(unused.moduleRef, PENDING)).toBeInstanceOf(Promise);
			expect(getFrom(injected.moduleRef, PENDING)).toBe(5);
			expect(getFrom(fromFactory.moduleRef, PENDING)).toBe(5);
			for (const { context, moduleRef } of [unused, injected, fromFactory]) {
				await expect(resolveFrom(moduleRef, PENDING)).resolves.toBe(5);
				await context.close();
			}
		});

		it("resolves request-scoped values per context", async () => {
			const { context, moduleRef } = await createModuleRef({
				providers: [session(Scope.REQUEST)],
			});
			const contextId = { id: 1 };
			const first = await resolveFrom(moduleRef, SESSION, contextId);

			expect(() => getFrom(moduleRef, SESSION)).toThrow(/scoped provider/);
			await expect(resolveFrom(moduleRef, SESSION, contextId)).resolves.toBe(first);
			await expect(resolveFrom(context, SESSION, contextId)).resolves.toBe(first);
			await expect(resolveFrom(moduleRef, SESSION, { id: 1 })).resolves.not.toBe(first);
			await expect(resolveFrom(moduleRef, SESSION)).resolves.not.toBe(first);
			await context.close();
		});

		it("rejects with the error of a scoped factory", async () => {
			const error = new Error("No session");
			const { context, moduleRef } = await createModuleRef({
				providers: [
					provide(SESSION, {
						scope: Scope.REQUEST,
						useFactory: () => Promise.reject(error),
					}),
				],
			});

			await expect(resolveFrom(moduleRef, SESSION)).rejects.toBe(error);
			await context.close();
		});
	});

	describe("factory", () => {
		it("configures a dynamic module from its own imports", async () => {
			const dbConfig = loadDbConfig("5432");
			const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
				new modules.ConfigurableModuleBuilder().build();

			const context = await createContext({
				imports: [
					ConfigurableModuleClass.registerAsync(
						factory({
							// The module type differs between NestJS versions.
							// oxlint-disable-next-line typescript/no-unsafe-type-assertion
							imports: [ConfigModule.forFeature(dbConfig) as ModuleImport],
							inject: [dbConfig, optional(MISSING)],
							useFactory: ({ host, port }, missing) => {
								expect(missing).toBeUndefined();

								return { url: `${host}:${port}` };
							},
						}),
					),
				],
			});

			expect(context.get(MODULE_OPTIONS_TOKEN, { strict: false })).toEqual({
				url: "localhost:5432",
			});
			await context.close();
		});
	});

	// The first request loads Express, which can take seconds before the disk has cached it.
	describe("validated route parameters", { timeout: 30_000 }, () => {
		@modules.Controller("databases")
		class DatabasesController {
			@modules.Post(":replicas")
			create(
				@ValidParam("replicas", NumberSchema) replicas: number,
				@ValidBody(DbSchema) {
					host,
					port,
				}: { readonly host: string; readonly port: number },
				@ValidQuery("timeout", NumberSchema) timeout: number,
			) {
				return { host, port, replicas, timeout };
			}
		}

		const post = async (path: string, body: object) => {
			const app = await NestFactory.create(
				// oxlint-disable-next-line typescript/no-unsafe-type-assertion
				{ module: AppModule, controllers: [DatabasesController] } as never,
				{ logger: false, abortOnError: false },
			);
			await app.listen(0);
			try {
				const response = await fetch(new URL(path, await app.getUrl()), {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(body),
				});

				return { status: response.status, body: await response.json() };
			} finally {
				await app.close();
			}
		};

		it("passes the schema output to the handler", async () => {
			await expect(
				post("databases/2?timeout=30", { host: "localhost", port: "5432" }),
			).resolves.toEqual({
				status: 201,
				body: { host: "localhost", port: 5432, replicas: 2, timeout: 30 },
			});
		});

		it("answers an invalid value with the issues", async () => {
			await expect(
				post("databases/2?timeout=30", { host: "localhost", port: "none" }),
			).resolves.toEqual({
				status: 400,
				body: {
					statusCode: 400,
					error: "Bad Request",
					message: ["port: Expected a host and an integer port"],
				},
			});
			await expect(
				post("databases/two?timeout=30", { host: "localhost", port: "5432" }),
			).resolves.toMatchObject({ status: 400, body: { message: ["Expected a number"] } });
		});
	});

	describe("config", () => {
		it("injects a validated namespace and types ConfigService by path", async () => {
			const dbConfig = loadDbConfig("5432");
			const AppConfigService =
				token<
					nestmoreConfig.TypedConfigService<
						nestmoreConfig.ConfigShape<{ db: typeof dbConfig }>
					>
				>()(ConfigService);

			const context = await createContext({
				imports: [
					ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [dbConfig] }),
				],
				providers: [
					provide(DB_URL, {
						inject: [dbConfig],
						useFactory: ({ host, port }) => `postgres://${host}:${port}`,
					}),
					provide(PORT, {
						inject: [AppConfigService],
						useFactory: (config) => config.getOrThrow("db.port"),
					}),
					provide(REPLICAS, {
						inject: [AppConfigService],
						useFactory: (config) => config.get("db.replicas", 3),
					}),
				],
			});

			expect(context.get(DB_URL)).toBe("postgres://localhost:5432");
			expect(context.get(PORT)).toBe(5432);
			expect(context.get(REPLICAS)).toBe(3);
			await context.close();
		});

		it("resolves a namespace by its key and through a typed token", async () => {
			const dbConfig = loadDbConfig("5432");
			const context = await createContext({
				imports: [
					ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [dbConfig] }),
				],
				providers: [provide(DB_OPTIONS, { useExisting: dbConfig })],
			});

			expect(context.get(dbConfig.KEY)).toEqual({ host: "localhost", port: 5432 });
			expect(context.get(DB_OPTIONS)).toBe(context.get(dbConfig.KEY));
			await context.close();
		});

		it("replaces a namespace's value", async () => {
			const dbConfig = loadDbConfig("5432");
			const context = await createContext({
				providers: [
					provide(dbConfig, { useValue: { host: "test", port: 1 } }),
					provide(DB_URL, { inject: [dbConfig], useFactory: ({ host }) => host }),
				],
			});

			expect(context.get(DB_URL)).toBe("test");
			await context.close();
		});

		it("fails to start when a namespace is invalid", async () => {
			const dbConfig = loadDbConfig("not a port");

			await expect(
				createContext({
					imports: [
						ConfigModule.forRoot({
							isGlobal: true,
							ignoreEnvFile: true,
							load: [dbConfig],
						}),
					],
					providers: [
						provide(DB_URL, { inject: [dbConfig], useFactory: (db) => db.host }),
					],
				}),
			).rejects.toBeInstanceOf(ConfigValidationError);
		});
	});

	describe("CommonJS entry points", () => {
		it("load the same API", () => {
			expect(keys(modules.requireCommonJs("nestmore"))).toEqual(keys(nestmore));
			expect(keys(modules.requireCommonJs("nestmore/config"))).toEqual(keys(nestmoreConfig));
			expect(keys(modules.requireCommonJs("nestmore/http"))).toEqual(keys(nestmoreHttp));
		});
	});
};
