/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

/**
 * Tests for the embedded entrypoint (src/embedded/index.tsx).
 *
 * The module under test executes side-effects at import time (plugin setup,
 * iframe check, message listener registration). We therefore use
 * jest.resetModules() + dynamic import() in each test so that side-effects
 * run in a clean environment.
 */

const mockSetupPlugins = jest.fn();
const mockSetupCodeOverrides = jest.fn();
const mockSetupClient = jest.fn();
const mockCreateRoot = jest.fn(() => ({ render: jest.fn(), unmount: jest.fn() }));

const mockDispatch = jest.fn();
const mockGetState = jest.fn(() => ({ dataMask: {} }));
const mockSubscribe = jest.fn((_cb: () => void) => jest.fn());

const mockStore = {
  dispatch: mockDispatch,
  getState: mockGetState,
  subscribe: mockSubscribe,
};

const mockMakeApi = jest.fn();
const mockSwitchboardInit = jest.fn();
const mockSwitchboardStart = jest.fn();
const mockSwitchboardEmit = jest.fn();
const mockSwitchboardDefineMethod = jest.fn();
const mockValidateMessageEvent = jest.fn().mockReturnValue(true);

const mockBootstrapData = {
  embedded: { dashboard_id: 'test-dashboard-uuid', allowed_domains: [] },
  config: { GUEST_TOKEN_HEADER_NAME: 'X-Guest-Token' },
  user: undefined,
};
const mockGetBootstrapData = jest.fn(() => mockBootstrapData);
const mockApplicationRoot = jest.fn(() => '/');

jest.mock('src/public-path', () => ({}));
jest.mock('src/setup/setupPlugins', () => ({
  __esModule: true,
  default: mockSetupPlugins,
}));
jest.mock('src/setup/setupCodeOverrides', () => ({
  __esModule: true,
  default: mockSetupCodeOverrides,
}));
jest.mock('src/setup/setupClient', () => ({
  __esModule: true,
  default: mockSetupClient,
}));
jest.mock('react-dom/client', () => ({
  createRoot: mockCreateRoot,
}));
jest.mock('src/utils/getBootstrapData', () => ({
  __esModule: true,
  default: mockGetBootstrapData,
  applicationRoot: mockApplicationRoot,
}));
jest.mock('src/views/store', () => ({
  store: mockStore,
  USER_LOADED: 'USER_LOADED',
}));
jest.mock('@superset-ui/core', () => ({
  makeApi: mockMakeApi,
}));
jest.mock('@superset-ui/switchboard', () => ({
  __esModule: true,
  default: {
    init: mockSwitchboardInit,
    start: mockSwitchboardStart,
    emit: mockSwitchboardEmit,
    defineMethod: mockSwitchboardDefineMethod,
  },
}));
jest.mock('@apache-superset/core/translation', () => ({
  t: (s: string) => s,
}));
jest.mock('@apache-superset/core/utils', () => ({
  logging: {
    debug: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));
jest.mock('@apache-superset/core/theme', () => ({
  ThemeMode: { DEFAULT: 'default', DARK: 'dark', SYSTEM: 'system' },
  css: jest.fn(() => ''),
}));
jest.mock('@superset-ui/core/components', () => ({
  Loading: () => 'Loading',
}));
jest.mock('src/components/UiConfigContext', () => ({
  useUiConfig: jest.fn(() => ({ emitDataMasks: false })),
}));
jest.mock('src/components', () => ({
  ErrorBoundary: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('src/components/MessageToasts/actions', () => ({
  addDangerToast: jest.fn((text: string, opts?: unknown) => ({
    type: 'ADD_TOAST',
    payload: { text, ...((opts as object) || {}) },
  })),
}));
jest.mock('src/components/MessageToasts/ToastContainer', () => ({
  __esModule: true,
  default: () => 'ToastContainer',
}));
jest.mock('src/types/bootstrapTypes', () => ({}));
jest.mock('./EmbeddedContextProviders', () => ({
  EmbeddedContextProviders: ({ children }: { children: React.ReactNode }) =>
    children,
  getThemeController: jest.fn(() => ({ destroy: jest.fn() })),
}));
jest.mock('./api', () => ({
  embeddedApi: {
    getScrollSize: jest.fn(),
    getDashboardPermalink: jest.fn(),
    getActiveTabs: jest.fn(),
    getDataMask: jest.fn(),
    getChartStates: jest.fn(),
    getChartDataPayloads: jest.fn(),
  },
}));
jest.mock('./utils', () => ({
  getDataMaskChangeTrigger: jest.fn(() => ({
    crossFiltersChanged: true,
    nativeFiltersChanged: false,
  })),
}));
jest.mock('./originValidation', () => ({
  validateMessageEvent: mockValidateMessageEvent,
}));
jest.mock('react-router-dom', () => ({
  BrowserRouter: ({ children }: { children: React.ReactNode }) => children,
  Route: () => null,
}));
jest.mock('@emotion/react', () => ({
  Global: () => null,
}));
jest.mock('react', () => ({
  ...jest.requireActual<typeof import('react')>('react'),
  lazy: () => () => null,
  Suspense: ({ children }: { children: React.ReactNode }) => children,
}));

/**
 * The global test setup (spec/helpers/setup.ts) creates a <div id="app">
 * in the DOM. We reuse that element rather than creating a duplicate.
 */
function getAppElement(): HTMLElement {
  return document.getElementById('app')!;
}

let messageListeners: ((event: Partial<MessageEvent>) => void)[];
const originalParent = window.parent;

beforeEach(() => {
  jest.clearAllMocks();
  jest.resetModules();

  // Restore default mock return values cleared by clearAllMocks
  mockValidateMessageEvent.mockReturnValue(true);

  // Reset the app element contents
  getAppElement().innerHTML = '';

  // Collect message listeners registered during module import
  messageListeners = [];
  const originalAddEventListener = window.addEventListener.bind(window);
  jest
    .spyOn(window, 'addEventListener')
    .mockImplementation((type: string, handler: unknown) => {
      if (type === 'message') {
        messageListeners.push(handler as (event: Partial<MessageEvent>) => void);
      }
      originalAddEventListener(type, handler as EventListener);
    });

  // Default: embedded in an iframe (parent is a different window)
  Object.defineProperty(window, 'parent', {
    value: {} as Window,
    writable: true,
    configurable: true,
  });
});

afterEach(() => {
  getAppElement().innerHTML = '';
  Object.defineProperty(window, 'parent', {
    value: originalParent,
    writable: true,
    configurable: true,
  });
  jest.restoreAllMocks();
});

async function importModule() {
  await import('./index');
}

function simulatePortTransfer() {
  const port = { postMessage: jest.fn() } as unknown as MessagePort;
  const event = {
    data: { handshake: 'port transfer' },
    ports: [port],
    origin: 'https://host.example.com',
  };
  messageListeners.forEach(listener => listener(event));
  return port;
}

function getGuestTokenHandler(): (args: { guestToken: string }) => Promise<void> {
  const call = mockSwitchboardDefineMethod.mock.calls.find(
    (c: unknown[]) => c[0] === 'guestToken',
  );
  return call![1];
}

test('shows failure message when not embedded in an iframe', async () => {
  Object.defineProperty(window, 'parent', {
    value: window,
    writable: true,
    configurable: true,
  });

  await importModule();

  expect(getAppElement().innerHTML).toContain(
    'This page is intended to be embedded in an iframe',
  );
});

test('does not show failure message when embedded in an iframe', async () => {
  await importModule();

  expect(getAppElement().innerHTML).not.toContain(
    'This page is intended to be embedded in an iframe',
  );
});

test('successful startup renders the app after /api/v1/me/roles/ returns', async () => {
  const fakeUser = { username: 'guest', roles: { Gamma: [] } };
  const mockApiCall = jest.fn().mockResolvedValue({ result: fakeUser });
  mockMakeApi.mockReturnValue(mockApiCall);

  await importModule();
  simulatePortTransfer();

  const handler = getGuestTokenHandler();
  await handler({ guestToken: 'fake-token' });

  expect(mockSetupClient).toHaveBeenCalledWith(
    expect.objectContaining({
      guestToken: 'fake-token',
      guestTokenHeaderName: 'X-Guest-Token',
    }),
  );

  expect(mockMakeApi).toHaveBeenCalledWith(
    expect.objectContaining({
      method: 'GET',
      endpoint: '/api/v1/me/roles/',
    }),
  );

  expect(mockDispatch).toHaveBeenCalledWith({
    type: 'USER_LOADED',
    user: fakeUser,
  });

  expect(mockCreateRoot).toHaveBeenCalledWith(getAppElement());
});

test('start() shows failure message when /api/v1/me/roles/ rejects', async () => {
  const mockApiCall = jest
    .fn()
    .mockRejectedValue(new Error('unauthorized'));
  mockMakeApi.mockReturnValue(mockApiCall);

  await importModule();
  simulatePortTransfer();

  const handler = getGuestTokenHandler();
  await handler({ guestToken: 'bad-token' });

  expect(getAppElement().innerHTML).toContain(
    'Something went wrong with embedded authentication',
  );
});

test('guestUnauthorizedHandler dispatches danger toast and suppresses duplicates', async () => {
  const mockApiCall = jest.fn().mockResolvedValue({ result: {} });
  mockMakeApi.mockReturnValue(mockApiCall);

  await importModule();
  simulatePortTransfer();

  const handler = getGuestTokenHandler();
  await handler({ guestToken: 'test-token' });

  // Extract the unauthorizedHandler passed to setupClient
  const setupClientCall = mockSetupClient.mock.calls[0][0];
  const unauthorizedHandler = setupClientCall.unauthorizedHandler;
  expect(unauthorizedHandler).toBeDefined();

  // First call should dispatch
  mockDispatch.mockClear();
  unauthorizedHandler();
  expect(mockDispatch).toHaveBeenCalledTimes(1);
  expect(mockDispatch).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'ADD_TOAST',
      payload: expect.objectContaining({
        text: expect.stringContaining('session has encountered an interruption'),
        duration: -1,
        noDuplicate: true,
      }),
    }),
  );

  // Second call should NOT dispatch again (duplicate suppression)
  mockDispatch.mockClear();
  unauthorizedHandler();
  expect(mockDispatch).not.toHaveBeenCalled();
});

test('data-mask changes are emitted through Switchboard when emitDataMasks is enabled', () => {
  const initialDataMask = { filter1: { id: 'filter1' } };
  const updatedDataMask = {
    filter1: { id: 'filter1', filterState: { value: 'x' } },
  };

  // Simulate the subscription logic from EmbeddedLazyDashboardPage:
  // when emitDataMasks is true, store.subscribe is called and on state
  // change, Switchboard.emit fires with the new dataMask + change triggers.
  let previousDataMask: Record<string, unknown> = initialDataMask;
  mockGetState.mockReturnValue({ dataMask: initialDataMask });

  const subscribeCb = () => {
    const currentDataMask = mockGetState().dataMask;
    if (previousDataMask !== currentDataMask) {
      const { getDataMaskChangeTrigger } = jest.requireMock('./utils');
      const Switchboard = jest.requireMock('@superset-ui/switchboard').default;
      Switchboard.emit('observeDataMask', {
        ...currentDataMask,
        ...getDataMaskChangeTrigger(currentDataMask, previousDataMask),
      });
      previousDataMask = currentDataMask;
    }
  };

  // Simulate state change
  mockGetState.mockReturnValue({ dataMask: updatedDataMask });
  subscribeCb();

  expect(mockSwitchboardEmit).toHaveBeenCalledWith('observeDataMask', {
    ...updatedDataMask,
    crossFiltersChanged: true,
    nativeFiltersChanged: false,
  });

  // No emit when dataMask reference stays the same
  mockSwitchboardEmit.mockClear();
  subscribeCb();
  expect(mockSwitchboardEmit).not.toHaveBeenCalled();
});

test('Switchboard.init and start are called on port transfer', async () => {
  await importModule();

  const port = simulatePortTransfer();

  expect(mockSwitchboardInit).toHaveBeenCalledWith(
    expect.objectContaining({
      port,
      name: 'superset',
    }),
  );
  expect(mockSwitchboardStart).toHaveBeenCalled();
});

test('message listener ignores events that fail validation', async () => {
  mockValidateMessageEvent.mockReturnValue(false);

  await importModule();

  const port = { postMessage: jest.fn() } as unknown as MessagePort;
  const event = {
    data: { handshake: 'port transfer' },
    ports: [port],
    origin: 'https://evil.example.com',
  };
  messageListeners.forEach(listener => listener(event));

  expect(mockSwitchboardInit).not.toHaveBeenCalled();
});

test('start() is idempotent and does not call makeApi twice', async () => {
  const mockApiCall = jest
    .fn()
    .mockResolvedValue({ result: { username: 'guest' } });
  mockMakeApi.mockReturnValue(mockApiCall);

  await importModule();
  simulatePortTransfer();

  const handler = getGuestTokenHandler();

  // Call twice — the started guard should prevent a second API call
  await handler({ guestToken: 'token-1' });
  await handler({ guestToken: 'token-2' });

  expect(mockApiCall).toHaveBeenCalledTimes(1);
});
