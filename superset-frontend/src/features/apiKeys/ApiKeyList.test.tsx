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
import { render, screen, waitFor } from 'spec/helpers/testing-library';
import { SupersetClient } from '@superset-ui/core';
import { Modal } from '@superset-ui/core/components';
import { ApiKeyList, ApiKey } from './ApiKeyList';

const mockToasts = {
  addDangerToast: jest.fn(),
  addSuccessToast: jest.fn(),
};

jest.mock('src/components/MessageToasts/withToasts', () => ({
  __esModule: true,
  default: (Component: React.ComponentType) => Component,
  useToasts: () => mockToasts,
}));

const listEndpoint = 'glob:*/api/v1/security/api_keys/';
const deleteEndpoint = 'glob:*/api/v1/security/api_keys/*';

const activeKey: ApiKey = {
  uuid: 'uuid-1',
  name: 'My Key',
  key_prefix: 'sk_abc',
  active: true,
  created_on: '2025-01-15T10:00:00Z',
  expires_on: null,
  revoked_on: null,
  last_used_on: '2025-06-01T12:00:00Z',
  scopes: null,
};

const revokedKey: ApiKey = {
  uuid: 'uuid-2',
  name: 'Old Key',
  key_prefix: 'sk_xyz',
  active: false,
  created_on: '2024-06-01T10:00:00Z',
  expires_on: null,
  revoked_on: '2025-01-01T00:00:00Z',
  last_used_on: null,
  scopes: null,
};

beforeEach(async () => {
  jest.clearAllMocks();
  fetchMock.removeRoutes();
  fetchMock.clearHistory();
  fetchMock.get('glob:*/api/v1/security/csrf_token/*', { result: '1234' });
  await SupersetClient.configure({
    protocol: 'http:',
    host: 'localhost',
  }).init();
});

test('renders fetched API keys in the table', async () => {
  fetchMock.get(listEndpoint, { result: [activeKey, revokedKey] });

  render(<ApiKeyList />, { useRedux: true });

  expect(await screen.findByText('My Key')).toBeInTheDocument();
  expect(screen.getByText('Old Key')).toBeInTheDocument();
  expect(screen.getByText(/sk_abc/)).toBeInTheDocument();
  expect(screen.getByText('Active')).toBeInTheDocument();
  expect(screen.getByText('Revoked')).toBeInTheDocument();
});

test('shows danger toast on fetch failure', async () => {
  fetchMock.get(listEndpoint, {
    status: 400,
    body: { message: 'Bad Request' },
  });

  render(<ApiKeyList />, { useRedux: true });

  await waitFor(() => {
    expect(mockToasts.addDangerToast).toHaveBeenCalledWith(
      'Failed to fetch API keys',
    );
  });
});

test('calls Modal.confirm when Revoke is clicked and handles success', async () => {
  fetchMock.get(listEndpoint, { result: [activeKey] });

  const confirmSpy = jest.spyOn(Modal, 'confirm').mockImplementation(() => {});

  render(<ApiKeyList />, { useRedux: true });

  const revokeButton = await screen.findByText('Revoke');
  revokeButton.click();

  expect(confirmSpy).toHaveBeenCalledTimes(1);

  const confirmCall = confirmSpy.mock.calls[0][0];
  expect(confirmCall?.okType).toBe('danger');

  fetchMock.delete(deleteEndpoint, {});
  fetchMock.get(listEndpoint, { result: [] }, { overwriteRoutes: true });

  await confirmCall?.onOk?.();

  expect(
    fetchMock.callHistory.calls(deleteEndpoint).length,
  ).toBeGreaterThan(0);
  expect(mockToasts.addSuccessToast).toHaveBeenCalledWith(
    'API key revoked successfully',
  );

  confirmSpy.mockRestore();
});

test('shows danger toast when revoke fails', async () => {
  fetchMock.get(listEndpoint, { result: [activeKey] });

  const confirmSpy = jest.spyOn(Modal, 'confirm').mockImplementation(() => {});

  render(<ApiKeyList />, { useRedux: true });

  const revokeButton = await screen.findByText('Revoke');
  revokeButton.click();

  const confirmCall = confirmSpy.mock.calls[0][0];

  fetchMock.delete(deleteEndpoint, {
    status: 400,
    body: { message: 'Bad Request' },
  });

  await confirmCall?.onOk?.();

  expect(mockToasts.addDangerToast).toHaveBeenCalledWith(
    'Failed to revoke API key',
  );

  confirmSpy.mockRestore();
});

test('does not show Revoke button for revoked keys', async () => {
  fetchMock.get(listEndpoint, { result: [revokedKey] });

  render(<ApiKeyList />, { useRedux: true });

  await screen.findByText('Old Key');

  expect(screen.queryByText('Revoke')).not.toBeInTheDocument();
});

test('renders Expired status for keys past expiry', async () => {
  const expiredKey: ApiKey = {
    ...activeKey,
    uuid: 'uuid-3',
    name: 'Expired Key',
    expires_on: '2020-01-01T00:00:00Z',
  };

  fetchMock.get(listEndpoint, { result: [expiredKey] });

  render(<ApiKeyList />, { useRedux: true });

  expect(await screen.findByText('Expired')).toBeInTheDocument();
});

test('renders Inactive status for inactive non-revoked keys', async () => {
  const inactiveKey: ApiKey = {
    ...activeKey,
    uuid: 'uuid-4',
    name: 'Inactive Key',
    active: false,
    revoked_on: null,
    expires_on: null,
  };

  fetchMock.get(listEndpoint, { result: [inactiveKey] });

  render(<ApiKeyList />, { useRedux: true });

  expect(await screen.findByText('Inactive')).toBeInTheDocument();
});
