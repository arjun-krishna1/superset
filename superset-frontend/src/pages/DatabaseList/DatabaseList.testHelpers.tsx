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
import fetchMock from 'fetch-mock';
import { render } from 'spec/helpers/testing-library';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import { QueryParamProvider } from 'use-query-params';
import { ReactRouter5Adapter } from 'use-query-params/adapters/react-router-5';
import DatabaseList from 'src/pages/DatabaseList';

interface UserState {
  userId: string | number;
  firstName: string;
  lastName: string;
  roles?: Record<string, string[][]>;
}

interface StoreState {
  user?: UserState & { roles?: Record<string, string[][]> };
  common?: {
    conf?: {
      CSV_EXTENSIONS?: string[];
      COLUMNAR_EXTENSIONS?: string[];
      EXCEL_EXTENSIONS?: string[];
      ALLOWED_EXTENSIONS?: string[];
      SYNC_DB_PERMISSIONS_IN_ASYNC_MODE?: boolean;
    };
  };
}

interface DatabaseFixture {
  id: number;
  database_name: string;
  backend: string;
  allow_run_async: boolean;
  allow_dml: boolean;
  allow_file_upload: boolean;
  expose_in_sqllab: boolean;
  changed_on_delta_humanized: string;
  changed_by: {
    first_name: string;
    last_name: string;
    id: number;
  };
  engine_information?: { supports_file_upload: boolean };
}

interface ConnectionFixture extends DatabaseFixture {
  source_type?: 'database' | 'semantic_layer';
  sl_type?: string;
}

interface DatabaseListPropsOverrides {
  addDangerToast?: (msg: string) => void;
  addSuccessToast?: (msg: string) => void;
  addInfoToast?: (msg: string) => void;
  user?: UserState;
}

export const mockDatabases: DatabaseFixture[] = [
  {
    id: 1,
    database_name: 'PostgreSQL Main',
    backend: 'postgresql',
    allow_run_async: true,
    allow_dml: false,
    allow_file_upload: true,
    expose_in_sqllab: true,
    changed_on_delta_humanized: '1 day ago',
    changed_by: { first_name: 'Admin', last_name: 'User', id: 1 },
    engine_information: { supports_file_upload: true },
  },
  {
    id: 2,
    database_name: 'MySQL Analytics',
    backend: 'mysql',
    allow_run_async: false,
    allow_dml: true,
    allow_file_upload: false,
    expose_in_sqllab: true,
    changed_on_delta_humanized: '3 hours ago',
    changed_by: { first_name: 'Jane', last_name: 'Doe', id: 2 },
  },
];

export const mockCombinedConnections: ConnectionFixture[] = [
  {
    ...mockDatabases[0],
    source_type: 'database',
  },
  {
    id: 100,
    database_name: 'Looker SL',
    backend: 'looker',
    allow_run_async: false,
    allow_dml: false,
    allow_file_upload: false,
    expose_in_sqllab: false,
    changed_on_delta_humanized: '2 days ago',
    changed_by: { first_name: 'Bob', last_name: 'Smith', id: 3 },
    source_type: 'semantic_layer',
    sl_type: 'looker',
  },
];

export const mockAdminUser = {
  userId: 1,
  firstName: 'Admin',
  lastName: 'User',
  roles: {
    Admin: [
      ['can_read', 'Database'],
      ['can_write', 'Database'],
      ['can_export', 'Database'],
    ],
  },
};

export const API_ENDPOINTS = {
  DATABASE_INFO: 'glob:*/api/v1/database/_info*',
  DATABASE_LIST: 'glob:*/api/v1/database/?q=*',
  DATABASE_FILE_UPLOAD: 'glob:*/api/v1/database/?q=*upload_is_enabled*',
  DATABASE_RELATED_CHANGED_BY: 'glob:*/api/v1/database/related/changed_by*',
  SEMANTIC_LAYER_CONNECTIONS: 'glob:*/api/v1/semantic_layer/connections/*',
};

const createMockStore = (initialState: Partial<StoreState> = {}) =>
  configureStore({
    reducer: {
      user: (state = initialState.user || {}) => state,
      common: (state = initialState.common || {}) => state,
    },
    preloadedState: initialState,
    middleware: getDefaultMiddleware =>
      getDefaultMiddleware({
        serializableCheck: false,
        immutableCheck: false,
      }),
  });

const createDefaultStoreState = (user: UserState): StoreState => ({
  user: { ...user, roles: (user as typeof mockAdminUser).roles },
  common: {
    conf: {
      CSV_EXTENSIONS: ['csv'],
      COLUMNAR_EXTENSIONS: ['parquet'],
      EXCEL_EXTENSIONS: ['xlsx'],
      ALLOWED_EXTENSIONS: ['csv', 'parquet', 'xlsx'],
      SYNC_DB_PERMISSIONS_IN_ASYNC_MODE: false,
    },
  },
});

export const renderDatabaseList = (
  user: UserState,
  props: Partial<DatabaseListPropsOverrides> = {},
  storeState: Partial<StoreState> = {},
) => {
  const defaultStoreState = createDefaultStoreState(user);
  const storeStateWithUser = {
    ...defaultStoreState,
    user: { ...defaultStoreState.user, ...user },
    ...storeState,
  };

  const store = createMockStore(storeStateWithUser);

  return render(
    <Provider store={store}>
      <MemoryRouter>
        <QueryParamProvider adapter={ReactRouter5Adapter}>
          <DatabaseList user={user} {...props} />
        </QueryParamProvider>
      </MemoryRouter>
    </Provider>,
  );
};

export const setupMocks = () => {
  fetchMock.clearHistory().removeRoutes();

  fetchMock.get(
    API_ENDPOINTS.DATABASE_INFO,
    { permissions: ['can_read', 'can_write', 'can_export'] },
    { name: API_ENDPOINTS.DATABASE_INFO },
  );

  fetchMock.get(
    API_ENDPOINTS.DATABASE_LIST,
    { result: mockDatabases, count: mockDatabases.length },
    { name: API_ENDPOINTS.DATABASE_LIST, overwriteRoutes: true },
  );

  fetchMock.get(
    API_ENDPOINTS.SEMANTIC_LAYER_CONNECTIONS,
    {
      result: mockCombinedConnections,
      count: mockCombinedConnections.length,
    },
    { name: API_ENDPOINTS.SEMANTIC_LAYER_CONNECTIONS },
  );

  fetchMock.get(
    API_ENDPOINTS.DATABASE_RELATED_CHANGED_BY,
    { result: [], count: 0 },
    { name: API_ENDPOINTS.DATABASE_RELATED_CHANGED_BY },
  );
};
