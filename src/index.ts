// @torfax/foundation — public API barrel.
// Early development: this surface is not stable yet.

// Core contracts (framework-agnostic primitives: UidGenerator, ...)
export * from "./core";

// Cryptography (by purpose: password hashing, ...)
export * from "./crypto";

// Configuration
export * from "./config/ConfigService";
export * from "./config/buildVersion";

// Exceptions
export * from "./exceptions/HttpException";
export * from "./exceptions/ExceptionHandler";

// HTTP
export * from "./http/HttpResponse";
export * from "./http/HttpUtils";
export * from "./http/envelope";
export * from "./http/normalizeError";
export * from "./http/browserErrorPage";
export * from "./http/proxy";
export * from "./http/requestIds";
export * from "./http/staticWeb";

// Files
export * from "./files";
export * from "./files/FileAccessService";
export * from "./files/MulterFileUploadService";
export * from "./files/types/ProcessedFile";
export * from "./files/resolveStoreFileAccessUrl";

// Persistence / data access (Criteria pattern + TypeORM adapter)
export * from "./data";

// Utilities (namespaced: DateUtil, ObjectUtil, StringUtil, ZodUtils)
export * from "./utils";

// Validators
export * from "./validators/MatchClVal";

// Shared types
export * from "./types/DayOfWeek";
