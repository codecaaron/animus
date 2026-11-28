import { createInterface } from 'node:readline';

import type { AgentProject } from './agent-project';
import type { AnimusDescription, DescribedComponent } from './describe';

type JsonScalar = string | number | boolean | null;

interface JsonRecord {
  [key: string]: JsonValue;
}

type JsonValue = JsonScalar | JsonValue[] | JsonRecord;

interface RpcMessage {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: JsonRecord;
}

interface RpcError {
  code: number;
  message: string;
  data?: JsonValue;
}

class ProtocolError extends Error {
  constructor(
    readonly code: number,
    message: string,
    readonly data?: JsonValue
  ) {
    super(message);
  }
}

const MODERN_PROTOCOL_VERSIONS = ['2026-07-28'];
const LEGACY_PROTOCOL_VERSIONS = [
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
];
const BATCHING_PROTOCOL_VERSION = '2025-03-26';
const PROTOCOL_VERSION_KEY = 'io.modelcontextprotocol/protocolVersion';
const SERVER_INFO_KEY = 'io.modelcontextprotocol/serverInfo';
const UNSUPPORTED_PROTOCOL_VERSION = -32022;

const INSTRUCTIONS =
  "Animus compiles builder chains (ds.styles().variant().states().system().asElement()) to static CSS against the project's design system. Call describe_system before writing styles: use only the listed scale tokens, props, selector aliases and conditions, and prefer an existing component from list_components. Run check_source on a component before saving it; fix every tokenMiss and skipped property it reports.";

const SECTIONS = [
  'breakpoints',
  'colorModes',
  'scales',
  'declarationScales',
  'contextualVariables',
  'groups',
  'props',
  'selectors',
  'conditions',
  'keyframes',
  'positionTries',
  'viewTransitions',
  'components',
] as const;

type Section = (typeof SECTIONS)[number];

const TOOLS = [
  {
    name: 'describe_system',
    title: 'Describe the Animus design system',
    description:
      "The project's design system as JSON: token scales with their values, CSS variables and color-mode values, declaration scales with each key's declarations, breakpoints, color modes, prop groups and props with the scale each reads, selector and condition aliases, registered keyframes, position-try rules and view transitions with the reference an author writes for each, and every component with its element, variants, states and enabled prop groups. Pass sections to receive only some of them.",
    inputSchema: {
      type: 'object',
      properties: {
        sections: {
          type: 'array',
          items: { type: 'string', enum: [...SECTIONS] },
          description: 'Top-level sections to include (default: all)',
        },
        refresh: {
          type: 'boolean',
          description:
            'Re-read the project even when no analysed file has changed, for example after adding a file',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_components',
    title: 'List Animus components',
    description:
      'The components the project defines, each with its file, element, variants, states and accepted props, filtered by any of: a prop it accepts (a system prop, variant prop or state), a variant prop or option it has, or a name substring.',
    inputSchema: {
      type: 'object',
      properties: {
        prop: { type: 'string', description: 'A prop the component accepts' },
        variant: {
          type: 'string',
          description: 'A variant prop name or variant option',
        },
        name: {
          type: 'string',
          description: 'Case-insensitive substring of the component name',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'check_source',
    title: 'Check a source file against the design system',
    description:
      "Analyses one source against the project's system without building or writing anything: the components found, each skipped property with its reason and location, dynamic props, token misses, other diagnostics with their codes, and the CSS each component would emit. Pass source to check text that is not saved; filepath names it (relative to the project root) and decides how its imports resolve.",
    inputSchema: {
      type: 'object',
      properties: {
        filepath: {
          type: 'string',
          description:
            'Path of the file, relative to the project root or absolute',
        },
        source: {
          type: 'string',
          description: 'The source text; omit to read the file from disk',
        },
      },
      required: ['filepath'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

function optionalString(args: JsonRecord, key: string): string | undefined {
  const value = args[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new ProtocolError(-32602, `'${key}' must be a string`);
  }
  return value;
}

function selectSections(
  description: AnimusDescription,
  sections: JsonValue | undefined
): JsonRecord {
  const all = JSON.parse(JSON.stringify(description)) as JsonRecord;
  if (sections === undefined) return all;
  if (
    !Array.isArray(sections) ||
    !sections.every((section) =>
      SECTIONS.some((known: Section) => known === section)
    )
  ) {
    throw new ProtocolError(
      -32602,
      `'sections' must list some of: ${SECTIONS.join(', ')}`
    );
  }
  const kept = new Set<JsonValue>(sections);
  return Object.fromEntries(
    Object.entries(all).filter(
      ([key]) =>
        !SECTIONS.some((known: Section) => known === key) || kept.has(key)
    )
  );
}

function matches(
  component: DescribedComponent,
  prop: string | undefined,
  variant: string | undefined,
  name: string | undefined
): boolean {
  if (
    prop !== undefined &&
    !component.props.includes(prop) &&
    !component.states.includes(prop) &&
    !component.variants.some((entry) => entry.prop === prop)
  ) {
    return false;
  }
  if (
    variant !== undefined &&
    !component.variants.some(
      (entry) => entry.prop === variant || entry.options.includes(variant)
    )
  ) {
    return false;
  }
  return (
    name === undefined ||
    component.name.toLowerCase().includes(name.toLowerCase())
  );
}

async function callTool(
  project: AgentProject,
  name: string,
  args: JsonRecord
): Promise<JsonRecord> {
  if (name === 'describe_system') {
    const refresh = args.refresh === true;
    return selectSections(await project.describe(refresh), args.sections);
  }
  if (name === 'list_components') {
    const prop = optionalString(args, 'prop');
    const variant = optionalString(args, 'variant');
    const named = optionalString(args, 'name');
    const { components } = await project.describe();
    return JSON.parse(
      JSON.stringify({
        components: components.filter((component) =>
          matches(component, prop, variant, named)
        ),
      })
    ) as JsonRecord;
  }
  if (name === 'check_source') {
    const filepath = optionalString(args, 'filepath');
    if (filepath === undefined) {
      throw new ProtocolError(-32602, "'filepath' is required");
    }
    const source = optionalString(args, 'source');
    const report = await project.check([
      source === undefined ? { path: filepath } : { path: filepath, source },
    ]);
    return JSON.parse(JSON.stringify(report)) as JsonRecord;
  }
  throw new ProtocolError(-32602, `Unknown tool: ${name}`);
}

function requestedVersion(params: JsonRecord | undefined): string | null {
  const meta = params?._meta;
  if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) {
    return null;
  }
  const version = meta[PROTOCOL_VERSION_KEY];
  return typeof version === 'string' ? version : null;
}

export async function runMcpServer(
  project: AgentProject,
  version: string,
  input: NodeJS.ReadableStream = process.stdin,
  output: NodeJS.WritableStream = process.stdout
): Promise<void> {
  const serverInfo = { name: 'animus', version };
  const send = (message: JsonRecord): void => {
    output.write(`${JSON.stringify(message)}\n`);
  };
  const response = (
    id: string | number | null,
    outcome: { result: JsonRecord } | { error: RpcError }
  ): JsonRecord =>
    'result' in outcome
      ? { jsonrpc: '2.0', id, result: outcome.result }
      : {
          jsonrpc: '2.0',
          id,
          error: JSON.parse(JSON.stringify(outcome.error)) as JsonRecord,
        };
  const invalid = (): JsonRecord =>
    response(null, { error: { code: -32600, message: 'Invalid Request' } });
  let negotiated: string | null = null;

  const handle = async (message: RpcMessage): Promise<JsonRecord> => {
    const params = message.params;
    const modern = requestedVersion(params);
    if (modern !== null && !MODERN_PROTOCOL_VERSIONS.includes(modern)) {
      throw new ProtocolError(
        UNSUPPORTED_PROTOCOL_VERSION,
        'Unsupported protocol version',
        { supported: MODERN_PROTOCOL_VERSIONS, requested: modern }
      );
    }
    const finish = (result: JsonRecord): JsonRecord =>
      modern === null
        ? result
        : {
            resultType: 'complete',
            ...result,
            _meta: { [SERVER_INFO_KEY]: serverInfo },
          };
    switch (message.method) {
      case 'initialize': {
        const asked = params?.protocolVersion;
        negotiated =
          typeof asked === 'string' && LEGACY_PROTOCOL_VERSIONS.includes(asked)
            ? asked
            : LEGACY_PROTOCOL_VERSIONS[0]!;
        return {
          protocolVersion: negotiated,
          capabilities: { tools: {} },
          serverInfo,
          instructions: INSTRUCTIONS,
        };
      }
      case 'server/discover':
        return finish({
          supportedVersions: MODERN_PROTOCOL_VERSIONS,
          capabilities: { tools: {} },
          instructions: INSTRUCTIONS,
        });
      case 'ping':
        return finish({});
      case 'tools/list':
        return finish({
          tools: JSON.parse(JSON.stringify(TOOLS)) as JsonValue[],
        });
      case 'tools/call': {
        const name = params?.name;
        const args = params?.arguments ?? {};
        if (typeof name !== 'string') {
          throw new ProtocolError(-32602, "'name' must be a string");
        }
        if (typeof args !== 'object' || args === null || Array.isArray(args)) {
          throw new ProtocolError(-32602, "'arguments' must be an object");
        }
        if (!TOOLS.some((tool) => tool.name === name)) {
          throw new ProtocolError(-32602, `Unknown tool: ${name}`);
        }
        try {
          const structured = await callTool(project, name, args);
          return finish({
            content: [{ type: 'text', text: JSON.stringify(structured) }],
            structuredContent: structured,
            isError: false,
          });
        } catch (error) {
          if (error instanceof ProtocolError) throw error;
          return finish({
            content: [
              {
                type: 'text',
                text: error instanceof Error ? error.message : String(error),
              },
            ],
            isError: true,
          });
        }
      }
      default:
        throw new ProtocolError(
          -32601,
          `Method not found: ${String(message.method)}`
        );
    }
  };

  const reply = async (message: JsonValue): Promise<JsonRecord | null> => {
    if (
      message === null ||
      typeof message !== 'object' ||
      Array.isArray(message)
    ) {
      return invalid();
    }
    const rpc: RpcMessage = message;
    if (typeof rpc.method !== 'string') {
      return rpc.id === undefined ? invalid() : null;
    }
    const id = rpc.id;
    if (id === undefined) return null;
    try {
      return response(id, { result: await handle(rpc) });
    } catch (error) {
      return response(id, {
        error:
          error instanceof ProtocolError
            ? { code: error.code, message: error.message, data: error.data }
            : { code: -32603, message: String(error) },
      });
    }
  };

  let queue = Promise.resolve();
  const lines = createInterface({ input, crlfDelay: Infinity });
  for await (const line of lines) {
    if (line.trim() === '') continue;
    let message: JsonValue;
    try {
      message = JSON.parse(line) as JsonValue;
    } catch {
      send(response(null, { error: { code: -32700, message: 'Parse error' } }));
      continue;
    }
    queue = queue.then(async () => {
      if (
        Array.isArray(message) &&
        message.length > 0 &&
        negotiated === BATCHING_PROTOCOL_VERSION
      ) {
        const replies: JsonRecord[] = [];
        for (const entry of message) {
          const answer = await reply(entry);
          if (answer !== null) replies.push(answer);
        }
        if (replies.length > 0) output.write(`${JSON.stringify(replies)}\n`);
        return;
      }
      const answer = await reply(message);
      if (answer !== null) send(answer);
    });
  }
  await queue;
}
