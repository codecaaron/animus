import type { HostExtensionPolicy } from '../pipeline/host-extensions';
import type { WorkspacePackages } from '../pipeline/workspace-packages';

export interface SessionResolutionContext {
  readonly conditions: readonly string[];
  readonly workspaces: WorkspacePackages;
  readonly extensions: HostExtensionPolicy;
  readonly instances?: Readonly<Record<string, string>>;
}
