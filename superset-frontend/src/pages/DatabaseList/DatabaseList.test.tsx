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
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import fetchMock from 'fetch-mock';
import { isFeatureEnabled } from '@superset-ui/core';
import { ComponentType } from 'react';
import {
  setupMocks,
  renderDatabaseList,
  mockAdminUser,
  API_ENDPOINTS,
} from './DatabaseList.testHelpers';

jest.setTimeout(15000);

jest.mock('@superset-ui/core', () => ({
  ...jest.requireActual('@superset-ui/core'),
  isFeatureEnabled: jest.fn(),
}));

jest.mock('src/components/MessageToasts/withToasts', () => ({
  __esModule: true,
  default: <P extends object>(Component: ComponentType<P>) => Component,
}));

jest.mock('src/features/databases/DatabaseModal', () => ({
  __esModule: true,
  default: ({ show }: { show: boolean }) =>
    show ? <div data-test="database-modal" /> : null,
}));

jest.mock('src/features/databases/UploadDataModel', () => ({
  __esModule: true,
  default: () => <div data-testid="upload-data-modal" />,
}));

jest.mock('src/features/semanticLayers/SemanticLayerModal', () => ({
  __esModule: true,
  default: () => <div data-testid="semantic-layer-modal" />,
}));

jest.mock('src/utils/export', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockIsFeatureEnabled = isFeatureEnabled as jest.MockedFunction<
  typeof isFeatureEnabled
>;

beforeEach(() => {
  setupMocks();
  mockIsFeatureEnabled.mockReturnValue(false);
});

afterEach(async () => {
  jest.useRealTimers();
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  window.history.replaceState({}, '', '/');
  fetchMock.clearHistory().removeRoutes();
  jest.restoreAllMocks();
});

test('renders the Databases page title when semantic layers disabled', async () => {
  renderDatabaseList(mockAdminUser);
  expect(await screen.findByText('Databases')).toBeInTheDocument();
});

test('fetches database info and list data on mount', async () => {
  renderDatabaseList(mockAdminUser);
  await waitFor(() => {
    expect(
      fetchMock.callHistory.calls(/database\/_info/).length,
    ).toBeGreaterThanOrEqual(1);
  });
  await waitFor(() => {
    expect(
      fetchMock.callHistory.calls(/database\/\?q/).length,
    ).toBeGreaterThanOrEqual(1);
  });
});

test('renders database rows from useListViewResource', async () => {
  renderDatabaseList(mockAdminUser);
  expect(await screen.findByText('PostgreSQL Main')).toBeInTheDocument();
  expect(screen.getByText('MySQL Analytics')).toBeInTheDocument();
});

test('renders "Data connections" title when semantic layers enabled', async () => {
  mockIsFeatureEnabled.mockReturnValue(true);
  renderDatabaseList(mockAdminUser);
  expect(await screen.findByText('Data connections')).toBeInTheDocument();
});

test('fetches from combined semantic layer endpoint when flag is enabled', async () => {
  mockIsFeatureEnabled.mockReturnValue(true);
  renderDatabaseList(mockAdminUser);
  await waitFor(() => {
    expect(
      fetchMock.callHistory.calls(/semantic_layer\/connections/).length,
    ).toBeGreaterThanOrEqual(1);
  });
});

test('renders combined connection items when semantic layers enabled', async () => {
  mockIsFeatureEnabled.mockReturnValue(true);
  renderDatabaseList(mockAdminUser);
  expect(await screen.findByText('PostgreSQL Main')).toBeInTheDocument();
  expect(screen.getByText('Looker SL')).toBeInTheDocument();
});

test('shows danger toast when combined connections fetch fails', async () => {
  mockIsFeatureEnabled.mockReturnValue(true);
  fetchMock.removeRoutes({
    names: [API_ENDPOINTS.SEMANTIC_LAYER_CONNECTIONS],
  });
  fetchMock.get(API_ENDPOINTS.SEMANTIC_LAYER_CONNECTIONS, 500, {
    name: API_ENDPOINTS.SEMANTIC_LAYER_CONNECTIONS,
  });

  const addDangerToast = jest.fn();
  renderDatabaseList(mockAdminUser, { addDangerToast });

  await waitFor(() => {
    expect(addDangerToast).toHaveBeenCalledWith(
      'An error occurred while fetching connections',
    );
  });
});

test('shows "Database" create button when semantic layers disabled and canCreate', async () => {
  renderDatabaseList(mockAdminUser);
  expect(
    await screen.findByTestId('btn-create-database'),
  ).toBeInTheDocument();
});

test('shows "New" dropdown when semantic layers enabled and canCreate', async () => {
  mockIsFeatureEnabled.mockReturnValue(true);
  renderDatabaseList(mockAdminUser);
  expect(await screen.findByTestId('btn-create-new')).toBeInTheDocument();
});

test('opens database modal when clicking create button', async () => {
  renderDatabaseList(mockAdminUser);
  const createBtn = await screen.findByTestId('btn-create-database');
  fireEvent.click(createBtn);
  expect(await screen.findByTestId('database-modal')).toBeInTheDocument();
});

test('refreshes data when databaseAdded query param is set', async () => {
  window.history.replaceState({}, '', '/?databaseAdded=1');
  renderDatabaseList(mockAdminUser);

  await waitFor(() => {
    const dbCalls = fetchMock.callHistory.calls(/database\/\?q/);
    expect(dbCalls.length).toBeGreaterThanOrEqual(2);
  });
});

test('fetches file-upload-enabled databases on mount', async () => {
  renderDatabaseList(mockAdminUser);
  await waitFor(() => {
    const uploadCalls = fetchMock.callHistory.calls(
      /database\/\?q=.*upload_is_enabled/,
    );
    expect(uploadCalls.length).toBeGreaterThanOrEqual(1);
  });
});
