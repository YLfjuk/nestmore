// Counts the type instantiations each helper costs a consumer. The counts depend only
// on the code and the TypeScript version. After an intended change, or a TypeScript
// update, record new ones with `pnpm run bench:types -u` in this package.
import { bench } from "@ark/attest";
import { z } from "zod";

import { factory, InjectToken, optional, provide, token, type TokenValue } from "nestmore";
import {
	type ConfigPath,
	type ConfigPathValue,
	type TypedConfigService,
	validated,
} from "nestmore/config";
import { ValidBody, ValidParam } from "nestmore/http";

interface Database {
	readonly url: string;
}

class Logger {
	readonly name: string = "logger";
}

class Metrics {
	readonly count: number = 0;
}

const DB = token<Database>()("DB");
const REPLICA = token<Database>()("REPLICA");
const DB_URL = token<string>()("DB_URL");
const PORT = token<number>()("PORT");

const dbConfig = Object.assign(
	validated(z.object({ host: z.string() }), () => ({ host: "" })),
	{ KEY: "db", asProvider: () => ({}) },
);

const userSchema = z.object({ name: z.string() });
type User = z.output<typeof userSchema>;

class Repository {
	readonly dependencies: ReadonlyArray<unknown>;

	constructor(db: Database, port: number, logger: Logger) {
		this.dependencies = [db, port, logger];
	}
}

class Controller {
	update(id: string, user: User) {
		return { id, user };
	}
}

// A config with 390 paths. A cost that grows with every path shows up here.
interface Section {
	text: string;
	count: number;
	nested?: { text: string; deep?: { flag: boolean; list: Array<string> } };
}

interface Area {
	first: Section;
	second: Section & { id: 2 };
	third: Section & { id: 3 };
	fourth: Section & { id: 4 };
	fifth: Section & { id: 5 };
	tls: { mode: "off" } | { mode: "on"; cert: string };
}

interface LargeConfig {
	a: Area;
	b: Area & { id: "b" };
	c: Area & { id: "c" };
	d: Area & { id: "d" };
	e: Area & { id: "e" };
	f: Area & { id: "f" };
	g: Area & { id: "g" };
	h: Area & { id: "h" };
}

// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- It returns the type a bench measures.
declare const typeOf: <T>() => T;
declare const config: TypedConfigService<LargeConfig>;

// Work that every bench shares, so that the first one is not charged for it.
bench.baseline(() => [
	provide(PORT, { useValue: 5432 }),
	typeOf<User>(),
	typeOf<Awaited<ReturnType<typeof dbConfig>>>(),
]);

bench("token", () => token<Date>()("DATE")).types([14, "instantiations"]);

bench("TokenValue of a class", () => typeOf<TokenValue<typeof Metrics>>()).types([
	17,
	"instantiations",
]);

bench("TokenValue of a namespace", () => typeOf<TokenValue<typeof dbConfig>>()).types([
	83,
	"instantiations",
]);

bench("provide a value", () => provide(DB_URL, { useValue: "" })).types([54, "instantiations"]);

bench("provide a class", () => provide(Logger, { useClass: Logger })).types([83, "instantiations"]);

bench("provide an existing token", () => provide(DB, { useExisting: REPLICA })).types([
	68,
	"instantiations",
]);

bench("provide a factory", () =>
	provide(DB, {
		inject: [DB_URL, Logger, dbConfig, optional(Metrics)],
		useFactory: (url, logger, { host }, metrics) => ({
			url: [url, logger.name, host, metrics?.count].join(""),
		}),
	})).types([308, "instantiations"]);

bench("factory", () =>
	factory({
		inject: [DB_URL, Logger, dbConfig, optional(Metrics)],
		useFactory: (url, logger, { host }, metrics) => ({
			url: [url, logger.name, host, metrics?.count].join(""),
		}),
	})).types([254, "instantiations"]);

// Node cannot run decorator syntax, and a call checks the same types.
bench("InjectToken", () => [
	InjectToken(DB)(Repository, undefined, 0),
	InjectToken(PORT)(Repository, undefined, 1),
	InjectToken(Logger)(Repository, undefined, 2),
]).types([210, "instantiations"]);

bench("ValidParam and ValidBody", () => [
	ValidParam("id", userSchema.shape.name)(Controller.prototype, "update", 0),
	ValidBody(userSchema)(Controller.prototype, "update", 1),
]).types([420, "instantiations"]);

bench("ConfigPath", () => typeOf<ConfigPath<LargeConfig>>()).types([1165, "instantiations"]);

bench("ConfigPathValue", () =>
	typeOf<ConfigPathValue<LargeConfig, "a.first.nested.deep.flag">>()).types([
	168,
	"instantiations",
]);

bench("config.get", () => config.get("a.second.nested.deep.flag")).types([1366, "instantiations"]);

bench("config.get with a default", () => config.get("a.second.nested.deep.flag", true)).types([
	1482,
	"instantiations",
]);
