import type { RepositoryBundle } from "./interfaces";
import { createMockRepositories } from "./mock/adapters";

export * from "./interfaces";
export { createMockRepositories } from "./mock/adapters";

export const repositories: RepositoryBundle = createMockRepositories();
