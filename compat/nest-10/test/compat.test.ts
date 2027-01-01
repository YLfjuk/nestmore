import "reflect-metadata";

import { createRequire } from "node:module";

import { ConfigurableModuleBuilder, Controller, Post, Scope } from "@nestjs/common";
import type { ConfigurableModuleAsyncOptions, Provider } from "@nestjs/common";
import { ConfigModule, ConfigService, registerAs } from "@nestjs/config";
import { ContextIdFactory, ModuleRef, NestFactory } from "@nestjs/core";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { defineCompatSuite } from "@nestmore/compat-suite";
import * as nestmore from "nestmore";

defineCompatSuite({
	vitest: { describe, expect, it },
	NestFactory,
	ModuleRef,
	Scope,
	Controller,
	Post,
	ConfigurableModuleBuilder,
	ConfigModule,
	ConfigService,
	registerAs,
	requireCommonJs: createRequire(import.meta.url),
});

it("types lookups on this version's ModuleRef", () => {
	const DB_URL = nestmore.token<string>()("DB_URL");
	const lookups = (moduleRef: ModuleRef) => ({
		one: nestmore.getFrom(moduleRef, DB_URL),
		each: nestmore.getFrom(moduleRef, DB_URL, { each: true }),
		resolved: nestmore.resolveFrom(moduleRef, DB_URL, ContextIdFactory.create()),
	});

	expectTypeOf(lookups).returns.toEqualTypeOf<{
		one: string;
		each: Array<string>;
		resolved: Promise<string>;
	}>();
});

it("builds providers and async options that match this version's types", () => {
	const DB_URL = nestmore.token<string>()("DB_URL");

	expectTypeOf(nestmore.provide(DB_URL, { useValue: "" })).toExtend<Provider>();
	expectTypeOf(
		nestmore.provide(DB_URL, { inject: [], useFactory: () => "" }),
	).toExtend<Provider>();
	expectTypeOf(nestmore.factory({ inject: [DB_URL], useFactory: (url) => ({ url }) })).toExtend<
		ConfigurableModuleAsyncOptions<{ url: string }>
	>();
});
