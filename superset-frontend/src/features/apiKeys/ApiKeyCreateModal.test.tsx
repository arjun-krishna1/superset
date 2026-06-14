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
import {
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
} from 'spec/helpers/testing-library';
import { SupersetClient } from '@superset-ui/core';
import { ApiKeyCreateModal } from './ApiKeyCreateModal';

const mockToasts = {
  addDangerToast: jest.fn(),
  addSuccessToast: jest.fn(),
};

jest.mock('src/components/MessageToasts/withToasts', () => ({
  __esModule: true,
  default: (Component: React.ComponentType) => Component,
  useToasts: () => mockToasts,
}));

const createEndpoint = 'glob:*/api/v1/security/api_keys/';

const defaultProps = {
  show: true,
  onHide: jest.fn(),
  onSuccess: jest.fn(),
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

test('renders the create form with name input', () => {
  render(<ApiKeyCreateModal {...defaultProps} />, { useRedux: true });

  expect(screen.getByText('Create API Key')).toBeInTheDocument();
  expect(
    screen.getByPlaceholderText('e.g., CI/CD Pipeline, Analytics Script'),
  ).toBeInTheDocument();
});

test('shows created key view after successful submit', async () => {
  fetchMock.post(createEndpoint, {
    result: { key: 'secret-api-key-123' },
  });

  render(<ApiKeyCreateModal {...defaultProps} />, { useRedux: true });

  const nameInput = screen.getByPlaceholderText(
    'e.g., CI/CD Pipeline, Analytics Script',
  );
  await userEvent.type(nameInput, 'My Test Key');

  await waitFor(() => {
    expect(screen.getByTestId('form-modal-save-button')).toBeEnabled();
  });

  fireEvent.click(screen.getByTestId('form-modal-save-button'));

  expect(await screen.findByText('API Key Created')).toBeInTheDocument();
  expect(screen.getByDisplayValue('secret-api-key-123')).toBeInTheDocument();
  expect(mockToasts.addSuccessToast).toHaveBeenCalledWith(
    'API key created successfully',
  );
});

test('shows danger toast when API response has no key', async () => {
  fetchMock.post(createEndpoint, { result: {} });

  render(<ApiKeyCreateModal {...defaultProps} />, { useRedux: true });

  const nameInput = screen.getByPlaceholderText(
    'e.g., CI/CD Pipeline, Analytics Script',
  );
  await userEvent.type(nameInput, 'Bad Key');

  await waitFor(() => {
    expect(screen.getByTestId('form-modal-save-button')).toBeEnabled();
  });

  fireEvent.click(screen.getByTestId('form-modal-save-button'));

  await waitFor(() => {
    expect(mockToasts.addDangerToast).toHaveBeenCalledWith(
      'Failed to create API key',
    );
  });

  expect(screen.getByText('Create API Key')).toBeInTheDocument();
});

test('shows danger toast on post failure', async () => {
  fetchMock.post(createEndpoint, {
    status: 400,
    body: { message: 'Bad Request' },
  });

  render(<ApiKeyCreateModal {...defaultProps} />, { useRedux: true });

  const nameInput = screen.getByPlaceholderText(
    'e.g., CI/CD Pipeline, Analytics Script',
  );
  await userEvent.type(nameInput, 'Failing Key');

  await waitFor(() => {
    expect(screen.getByTestId('form-modal-save-button')).toBeEnabled();
  });

  fireEvent.click(screen.getByTestId('form-modal-save-button'));

  await waitFor(() => {
    expect(mockToasts.addDangerToast).toHaveBeenCalledWith(
      'Failed to create API key',
    );
  });
});

test('copies key to clipboard and shows Copied state', async () => {
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.assign(navigator, {
    clipboard: { writeText },
  });

  fetchMock.post(createEndpoint, {
    result: { key: 'copy-me-key' },
  });

  render(<ApiKeyCreateModal {...defaultProps} />, { useRedux: true });

  const nameInput = screen.getByPlaceholderText(
    'e.g., CI/CD Pipeline, Analytics Script',
  );
  await userEvent.type(nameInput, 'Copy Key');

  await waitFor(() => {
    expect(screen.getByTestId('form-modal-save-button')).toBeEnabled();
  });

  fireEvent.click(screen.getByTestId('form-modal-save-button'));

  const copyButton = await screen.findByText('Copy');
  fireEvent.click(copyButton);

  await waitFor(() => {
    expect(writeText).toHaveBeenCalledWith('copy-me-key');
  });

  expect(await screen.findByText('Copied!')).toBeInTheDocument();
});

test('shows danger toast when clipboard write fails', async () => {
  const writeText = jest
    .fn()
    .mockRejectedValue(new Error('Clipboard error'));
  Object.assign(navigator, {
    clipboard: { writeText },
  });

  fetchMock.post(createEndpoint, {
    result: { key: 'fail-copy-key' },
  });

  render(<ApiKeyCreateModal {...defaultProps} />, { useRedux: true });

  const nameInput = screen.getByPlaceholderText(
    'e.g., CI/CD Pipeline, Analytics Script',
  );
  await userEvent.type(nameInput, 'Fail Copy');

  await waitFor(() => {
    expect(screen.getByTestId('form-modal-save-button')).toBeEnabled();
  });

  fireEvent.click(screen.getByTestId('form-modal-save-button'));

  const copyButton = await screen.findByText('Copy');
  fireEvent.click(copyButton);

  await waitFor(() => {
    expect(mockToasts.addDangerToast).toHaveBeenCalledWith(
      'Failed to copy API key to clipboard',
    );
  });
});

test('calls onSuccess and onHide when Done is clicked after key creation', async () => {
  fetchMock.post(createEndpoint, {
    result: { key: 'done-key' },
  });

  render(<ApiKeyCreateModal {...defaultProps} />, { useRedux: true });

  const nameInput = screen.getByPlaceholderText(
    'e.g., CI/CD Pipeline, Analytics Script',
  );
  await userEvent.type(nameInput, 'Done Key');

  await waitFor(() => {
    expect(screen.getByTestId('form-modal-save-button')).toBeEnabled();
  });

  fireEvent.click(screen.getByTestId('form-modal-save-button'));

  const doneButton = await screen.findByText('Done');
  fireEvent.click(doneButton);

  expect(defaultProps.onSuccess).toHaveBeenCalled();
  expect(defaultProps.onHide).toHaveBeenCalled();
});
