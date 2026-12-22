# nestmore

Typed tokens, factory providers, and config for NestJS.

nestmore checks NestJS dependency injection at compile time. Tokens carry the
type of the value they provide, factory parameters follow their `inject` list,
and config namespaces are validated and typed. Everything it builds is a plain
NestJS token or provider, so it can sit next to code written without it.

nestmore supports NestJS 10, 11, and 12, `@nestjs/config` 3, 4, and 12, and
TypeScript 5.0 or later.

## Install

```sh
npm install nestmore
```

## Tokens

`token` gives a key the type of the value it provides. The first call takes the
value type, and the second takes the key:

```ts
import { token } from "nestmore";

export const DB_URL = token<string>()("DB_URL");
export const DB = token<Database>()(Symbol("DB"));
```

At runtime a token is its key, so `DB_URL` is the string `"DB_URL"`, and its
type keeps the literal key. A token works anywhere NestJS accepts one, such as
`@Inject(DB)` and `moduleRef.get(DB)`.

A class token provides its instance type. `token` can also give an existing
class token a different type:

```ts
const AppConfig = token<TypedConfigService<AppConfigShape>>()(ConfigService);
```

## Providers

`provide` builds a provider and checks it against the token's type. For a
factory provider, the parameter types come from the `inject` list:

```ts
import { optional, provide } from "nestmore";

export const dbProvider = provide(DB, {
	inject: [DB_URL, Logger, optional(Metrics)],
	useFactory: (url, logger, metrics) => connect(url, { logger, metrics }),
	//           string  Logger  Metrics | undefined
});
```

Reordering `inject` without reordering the parameters is a type error, and so
is a factory that returns something other than a `Database`. The factory may be
async.

`provide` also builds value, class, and existing-token providers:

```ts
provide(DB_URL, { useValue: "postgres://localhost" });
provide(Logger, { useClass: ConsoleLogger });
provide(PRIMARY_DB, { useExisting: DB });
```

List the results in a module's `providers` as usual.

A plain string or symbol that was not given a type provides `unknown`.

## Constructor injection

TypeScript gives parameter decorators no type information, so nestmore cannot
check `@Inject` parameters. `TokenValue` keeps the declared type tied to the
token:

```ts
import type { TokenValue } from "nestmore";

@Injectable()
export class UsersRepository {
	constructor(@Inject(DB) private readonly db: TokenValue<typeof DB>) {}
}
```

## Config

`nestmore/config` validates config namespaces with any
[Standard Schema](https://standardschema.dev) library, such as Zod, Valibot, or
ArkType. Wrap the load function with `validated` and pass the
result to `registerAs`:

```ts
import { registerAs } from "@nestjs/config";
import { z } from "zod";

import { validated } from "nestmore/config";

export const dbConfig = registerAs(
	"db",
	validated(z.object({ host: z.string(), port: z.coerce.number() }), () => ({
		host: process.env.DB_HOST,
		port: process.env.DB_PORT,
	})),
);
```

The namespace's type is the schema's output. When validation fails, the factory
rejects with a `ConfigValidationError` that lists every issue, and the
application fails to start.

On NestJS 10, `@nestjs/config` 3 accepts only string namespaces. Later versions
also accept symbols.

### Injecting a namespace

List a namespace in a factory's `inject` list to receive its validated value:

```ts
provide(DB, {
	inject: [dbConfig],
	useFactory: ({ host, port }) => connect(`postgres://${host}:${port}`),
});
```

### Typed `ConfigService`

`TypedConfigService` types `get` and `getOrThrow` by dot path. Describe the
loaded namespaces with `ConfigShape`, and give `ConfigService` that type with
`token`:

```ts
import { ConfigService } from "@nestjs/config";

import { token } from "nestmore";
import type { ConfigShape, TypedConfigService } from "nestmore/config";

type AppConfigShape = ConfigShape<{ db: typeof dbConfig }>;

export const AppConfig = token<TypedConfigService<AppConfigShape>>()(ConfigService);

provide(PORT, {
	inject: [AppConfig],
	useFactory: (config) => config.getOrThrow("db.port"), // number
});
```

## License

[MIT](../../LICENSE)
