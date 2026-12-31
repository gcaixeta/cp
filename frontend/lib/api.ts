import { getAuthToken, logout, refreshAuthToken, type LoginResponse } from './auth';
import { clientLogout, getClientToken, refreshClientToken } from './client-auth';

// Em produção (Docker), usa /api/v1 (Nginx remove /api e envia para backend:8080/v1)
// Em desenvolvimento, usa http://localhost:8080/v1 (acesso direto ao backend sem /api)
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/v1';

// ==========================================
// TYPE DEFINITIONS
// ==========================================

export interface Client {
  id: number;
  name: string;
  document: string;
  phone: string | null;
  address: string;
  bank: string | null;
  lateFeeRate: number | null;
  monthlyInterestRate: number | null;
  /** End of the contract between the CP and the client */
  contractEndDate: string | null;
}

export interface PaymentResponse {
  id: number;
  clientId: number;
  paymentGroupId: number;
  groupName: string;
  payerName: string;
  payerPhone: string | null;
  installmentNumber: number;
  totalInstallments: number;
  originalValue: number;
  overdueValue: number;
  dueDate: string;
  /** Last day to pay without late fee: the due date or, if it is not a business day, the next one */
  effectiveDueDate: string;
  paymentDate: string | null;
  paymentStatus: "PENDING" | "PAID" | "PAID_LATE" | "OVERDUE" | "CANCELED" | "RENEGOTIATED";
  observation: string;
  /** Value to pay today, late fee and interest included; null when not open */
  amountDue: number | null;
  expectedPaymentDate: string | null;
  closedAt: string | null;
  closedReason: string | null;
  /** The agreement that replaced this installment or, if it was not replaced, the one that created it */
  agreement: { date: string; balanceValue: number; totalValue: number } | null;
  /** This is the fee for cancelling the contract, and not one of its installments */
  terminationFee: boolean;
  /** The cancellation with a fee that closed this installment or, in the fee itself, the one that created it */
  termination: { date: string; baseValue: number; feeRate: number; feeValue: number } | null;
}

export interface GroupedPaymentResponse {
  mainPayment: PaymentResponse;
  overduePayments: PaymentResponse[];
}

export interface RecalculateOverdueInterestResult {
  paymentsMarkedOverdue: number;
  paymentsRecalculated: number;
}

export interface PaymentGroupData {
  id: number;
  payerName: string;
  payerDocument: string;
  payerPhone: string | null;
  monthlyValue: number;
  totalInstallments: number;
  paidInstallments: number;
  lateFeeRate: number;
  monthlyInterestRate: number;
  observation: string | null;
  client: Client;
}

// Helper function to add auth headers to requests
function getAuthHeaders(): HeadersInit {
  const token = getAuthToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
}

export class ApiError extends Error {
  constructor(public status: number, public serverMessage?: string) {
    super(`Request failed with status ${status}`);
    this.name = 'ApiError';
  }
}

// 409 = not possible in the current situation, 502 = the bank refused to cancel a boleto.
// In both, the backend explains it in a message meant for the user
export function getServerErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError && (error.status === 409 || error.status === 502) && error.serverMessage
    ? error.serverMessage
    : fallback;
}

// Helper function to handle API responses
async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(response.status, body?.message);
  }

  // Some endpoints return 204 No Content
  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();

  if (!text) {
    return undefined as T;
  }

  if (contentType.includes('application/json')) {
    return JSON.parse(text) as T;
  }

  // Fallback for non-JSON responses
  return text as unknown as T;
}

// Wrapper that handles 401 with automatic token refresh and retry
async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<Response> {
  const sentToken = getAuthToken();
  const response = await fetch(url, {
    ...options,
    headers: getAuthHeaders(),
  });

  if (response.status !== 401) {
    return response;
  }

  // Another request may have already renewed the token while this one was in flight
  const currentToken = getAuthToken();
  const newToken = currentToken !== sentToken ? currentToken : await refreshAuthToken();

  if (!newToken) {
    logout();
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  // Retry the original request with new token
  return fetch(url, {
    ...options,
    headers: getAuthHeaders(),
  });
}

export async function fetchClients(): Promise<Client[]> {
  const response = await fetchWithAuth(`${API_BASE_URL}/client`);
  return handleResponse<Client[]>(response);
}

export async function fetchGroupedPayments(filters: {
  clientId?: string;
  status?: string;
  month?: number;
  year?: number;
}): Promise<GroupedPaymentResponse[]> {
  const params = new URLSearchParams();
  if (filters.clientId && filters.clientId !== 'all') params.append('clientId', filters.clientId);
  if (filters.status && filters.status !== 'all') params.append('status', filters.status);
  if (filters.month) params.append('month', filters.month.toString());
  if (filters.year) params.append('year', filters.year.toString());

  const response = await fetchWithAuth(`${API_BASE_URL}/payment?${params.toString()}`);
  return handleResponse<GroupedPaymentResponse[]>(response);
}

export async function markPaymentAsPaid(paymentId: number): Promise<void> {
  const response = await fetchWithAuth(`${API_BASE_URL}/payment/${paymentId}/mark-as-paid`, {
    method: 'PATCH',
  });
  return handleResponse<void>(response);
}

export async function revertPaymentToPending(paymentId: number): Promise<void> {
  const response = await fetchWithAuth(`${API_BASE_URL}/payment/${paymentId}/revert-to-pending`, {
    method: 'PATCH',
  });
  return handleResponse<void>(response);
}

/** Replaces everything open in the contract. `totalValue` may differ from `totalRemaining`, but the installments must add up to it. */
export async function renegotiatePaymentGroup(id: number, data: {
  totalValue: number;
  installments: { dueDate: string; value: number }[];
  reason?: string;
}): Promise<PaymentResponse[]> {
  const response = await fetchWithAuth(`${API_BASE_URL}/payment-group/${id}/renegotiate`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return handleResponse<PaymentResponse[]>(response);
}

export async function cancelPayment(paymentId: number, reason?: string): Promise<PaymentResponse> {
  const response = await fetchWithAuth(`${API_BASE_URL}/payment/${paymentId}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
  return handleResponse<PaymentResponse>(response);
}

/** Undoes a cancellation or a renegotiation */
export async function reopenPayment(paymentId: number): Promise<PaymentResponse> {
  const response = await fetchWithAuth(`${API_BASE_URL}/payment/${paymentId}/reopen`, {
    method: 'POST',
  });
  return handleResponse<PaymentResponse>(response);
}

export async function fetchClientById(id: number): Promise<Client> {
  const response = await fetchWithAuth(`${API_BASE_URL}/client/${id}`);
  return handleResponse<Client>(response);
}

export async function createPaymentGroup(data: {
  clientId: number;
  payerName: string;
  payerDocument: string;
  payerPhone?: string;
  monthlyValue: number;
  totalInstallments: number;
  lateFeeRate?: number;
  monthlyInterestRate?: number;
  firstInstallmentDueDate: string; // ISO format YYYY-MM-DD
  observation?: string;
  generateBoletos?: boolean;
}): Promise<PaymentGroupData> {
  const response = await fetchWithAuth(`${API_BASE_URL}/payment-group`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return handleResponse<PaymentGroupData>(response);
}

// Boleto related functions
export interface BoletoResponse {
  id: number;
  paymentId: number;
  bankType: string;
  bankBoletoId: string | null;
  barcode: string | null;
  digitableLine: string | null;
  pdfUrl: string | null;
  status: string;
  errorMessage: string | null;
  createdAt: string;
}

export async function fetchBoletoByPaymentId(paymentId: number): Promise<BoletoResponse> {
  const response = await fetchWithAuth(`${API_BASE_URL}/boletos/payment/${paymentId}`);
  return handleResponse<BoletoResponse>(response);
}

export interface PaymentGroupListItem {
  id: number;
  groupName: string;
  payerName: string | null;
  clientName: string;
  clientId: number;
  payerDocument: string;
  payerPhone: string | null;
  totalInstallments: number;
  paidInstallments: number;
  openInstallments: number;
  /** Open and not late. Like the other counts, leaves the termination fee out */
  futureInstallments: number;
  futureInstallmentsValue: number;
  overdueInstallments: number;
  /** With late fee and interest up to today */
  overdueInstallmentsValue: number;
  canceled: boolean;
  lateFeeRate: number | null;
  monthlyInterestRate: number | null;
  monthlyValue: number;
  totalPaid: number;
  /** Late installments, with late fee and interest up to today */
  totalOverdue: number;
  /** What is late plus what is still to fall due */
  totalRemaining: number;
  creationDate: string | null;
  observation: string | null;
}

export async function fetchPaymentGroups(filters?: {
  clientId?: string;
}): Promise<PaymentGroupListItem[]> {
  const params = new URLSearchParams();
  if (filters?.clientId && filters.clientId !== 'all') params.append('clientId', filters.clientId);

  const response = await fetchWithAuth(`${API_BASE_URL}/payment-group?${params.toString()}`);
  return handleResponse<PaymentGroupListItem[]>(response);
}

export interface PaymentGroupDetails {
  contract: PaymentGroupListItem;
  /** Sum of the installments the contract was created with, before any agreement */
  initialBalance: number;
  /** Every installment, renegotiated and cancelled ones included, oldest due date first */
  payments: PaymentResponse[];
}

export async function fetchPaymentGroup(id: number): Promise<PaymentGroupDetails> {
  const response = await fetchWithAuth(`${API_BASE_URL}/payment-group/${id}`);
  return handleResponse<PaymentGroupDetails>(response);
}

export async function updatePaymentGroup(id: number, data: {
  payerName: string;
  payerPhone: string;
  observation: string;
}): Promise<PaymentGroupListItem> {
  const response = await fetchWithAuth(`${API_BASE_URL}/payment-group/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return handleResponse<PaymentGroupListItem>(response);
}

/** Cancels the installments still to fall due; paid ones stay */
export async function cancelPaymentGroup(id: number, data: {
  reason?: string;
  /** Required when there are late installments: true cancels them too, false keeps charging them */
  cancelOverdue?: boolean;
  /** Fraction (0.10 = 10%) of what is still to fall due, charged as a new payment */
  terminationFeeRate?: number;
  terminationFeeDueDate?: string;
}): Promise<void> {
  const response = await fetchWithAuth(`${API_BASE_URL}/payment-group/${id}/cancel`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return handleResponse<void>(response);
}

export async function deletePaymentGroup(id: number): Promise<void> {
  const response = await fetchWithAuth(`${API_BASE_URL}/payment-group/${id}`, {
    method: 'DELETE',
  });
  return handleResponse<void>(response);
}

export async function updatePayment(id: number, data: {
  originalValue: number;
  dueDate: string; // ISO format YYYY-MM-DD
  paymentDate?: string; // ISO format YYYY-MM-DD
  observation?: string;
  expectedPaymentDate?: string; // ISO format YYYY-MM-DD
  clearExpectedPaymentDate?: boolean;
}): Promise<PaymentResponse> {
  const response = await fetchWithAuth(`${API_BASE_URL}/payment/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return handleResponse<PaymentResponse>(response);
}

export async function fetchAllClients(): Promise<Client[]> {
  const response = await fetchWithAuth(`${API_BASE_URL}/client`);
  return handleResponse<Client[]>(response);
}

export async function createClient(data: {
  clientName: string;
  address: string;
  phone?: string;
  document: string;
  bank?: string;
  lateFeeRate?: number;
  monthlyInterestRate?: number;
  contractEndDate?: string;
}): Promise<Client> {
  const response = await fetchWithAuth(`${API_BASE_URL}/client`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return handleResponse<Client>(response);
}

export async function updateClient(id: number, data: {
  clientName: string;
  address: string;
  phone?: string;
  document: string;
  bank?: string;
  lateFeeRate?: number;
  monthlyInterestRate?: number;
  contractEndDate?: string;
  /** Fields left out are not changed, so removing the date must be explicit */
  clearContractEndDate?: boolean;
}): Promise<Client> {
  const response = await fetchWithAuth(`${API_BASE_URL}/client/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return handleResponse<Client>(response);
}

export interface ContractExpiration {
  clientId: number;
  clientName: string;
  contractEndDate: string;
  /** Day 30 of the previous month, since when it is listed */
  noticeDate: string;
  expired: boolean;
}

/** Clients whose contract with the CP is about to end or has ended */
export async function fetchContractExpirations(): Promise<ContractExpiration[]> {
  const response = await fetchWithAuth(`${API_BASE_URL}/client/contract-expirations`);
  return handleResponse<ContractExpiration[]>(response);
}

export async function deleteClient(id: number): Promise<void> {
  const response = await fetchWithAuth(`${API_BASE_URL}/client/${id}`, {
    method: 'DELETE',
  });
  return handleResponse<void>(response);
}

// ==========================================
// CLIENT ACCESS
// ==========================================

export interface ClientAccess {
  id: number;
  name: string;
  email: string | null;
  status: 'INVITED' | 'ACTIVE' | 'BLOCKED';
  /** Expiration of the link not used yet; null when there is none */
  inviteExpiresAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface ClientInvite {
  access: ClientAccess;
  /** Only this response carries it */
  inviteToken: string;
  expiresAt: string;
}

export async function fetchClientAccesses(clientId: number): Promise<ClientAccess[]> {
  const response = await fetchWithAuth(`${API_BASE_URL}/client/${clientId}/access`);
  return handleResponse<ClientAccess[]>(response);
}

export async function createClientAccess(clientId: number, name: string): Promise<ClientInvite> {
  const response = await fetchWithAuth(`${API_BASE_URL}/client/${clientId}/access`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
  return handleResponse<ClientInvite>(response);
}

export async function renewClientInvite(clientId: number, accessId: number): Promise<ClientInvite> {
  const response = await fetchWithAuth(`${API_BASE_URL}/client/${clientId}/access/${accessId}/invite`, {
    method: 'POST',
  });
  return handleResponse<ClientInvite>(response);
}

export async function setClientAccessBlocked(clientId: number, accessId: number, blocked: boolean): Promise<ClientAccess> {
  const response = await fetchWithAuth(
    `${API_BASE_URL}/client/${clientId}/access/${accessId}/${blocked ? 'block' : 'unblock'}`,
    { method: 'POST' }
  );
  return handleResponse<ClientAccess>(response);
}

export async function downloadMonthlyReport(clientId: number, month: number, year: number): Promise<Blob> {
  const response = await fetchWithAuth(
    `${API_BASE_URL}/report/client/${clientId}/monthly?month=${month}&year=${year}`
  );
  if (!response.ok) {
    throw new Error(`Failed to generate report: ${response.status}`);
  }
  return response.blob();
}

export async function recalculateOverdueInterest(): Promise<RecalculateOverdueInterestResult> {
  const response = await fetchWithAuth(`${API_BASE_URL}/jobs/recalculate-overdue-interest`, {
    method: 'POST',
  });
  return handleResponse<RecalculateOverdueInterestResult>(response);
}

// ==========================================
// WHATSAPP MONITORING
// ==========================================

export interface WhatsappStatsSummary {
  messagesSent: number;
  messagesDelivered: number;
  messagesRead: number;
  repliesReceived: number;
  debtorsContacted: number;
  debtorsOverdue: number;
  coveragePercent: number | null;
  averageResponseSeconds: number | null;
  installmentsPaidAfterContact: number;
}

export interface WhatsappContractStats {
  paymentGroupId: number;
  groupName: string;
  payerName: string;
  messagesSent: number;
  messagesDelivered: number;
  messagesRead: number;
  repliesReceived: number;
  firstContact: string | null;
  lastContact: string | null;
  daysSinceLastContact: number | null;
  installmentsPaidAfterContact: number;
}

export interface WhatsappStats {
  clientId: number;
  from: string;
  to: string;
  summary: WhatsappStatsSummary;
  contracts: WhatsappContractStats[];
}

export interface WhatsappMessageItem {
  id: number;
  paymentGroupId: number;
  groupName: string;
  payerName: string;
  phone: string;
  direction: 'OUT' | 'IN';
  status: 'SENT' | 'DELIVERED' | 'READ';
  sentAt: string;
  deliveredAt: string | null;
  readAt: string | null;
}

export interface WhatsappMessagesPage {
  clientId: number;
  from: string;
  to: string;
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  items: WhatsappMessageItem[];
}

export async function fetchWhatsappStats(
  clientId: number,
  from: string,
  to: string
): Promise<WhatsappStats> {
  const params = new URLSearchParams({ from, to });
  const response = await fetchWithAuth(
    `${API_BASE_URL}/clients/${clientId}/whatsapp-stats?${params.toString()}`
  );
  return handleResponse<WhatsappStats>(response);
}

export async function fetchWhatsappMessages(
  clientId: number,
  filters: {
    from: string;
    to: string;
    paymentGroupId?: number;
    direction?: 'OUT' | 'IN';
    page?: number;
    size?: number;
  }
): Promise<WhatsappMessagesPage> {
  const params = new URLSearchParams({ from: filters.from, to: filters.to });
  if (filters.paymentGroupId) params.append('paymentGroupId', String(filters.paymentGroupId));
  if (filters.direction) params.append('direction', filters.direction);
  params.append('page', String(filters.page ?? 0));
  params.append('size', String(filters.size ?? 50));
  const response = await fetchWithAuth(
    `${API_BASE_URL}/clients/${clientId}/whatsapp-messages?${params.toString()}`
  );
  return handleResponse<WhatsappMessagesPage>(response);
}

// ==========================================
// CLIENT AREA (/cliente)
// ==========================================

export interface PortalTotal {
  count: number;
  value: number;
}

export interface PortalSummary {
  clientName: string;
  month: number;
  year: number;
  /** Paid during the month, whatever the due date */
  received: PortalTotal;
  /** Due in the month and not paid, late ones included */
  receivable: PortalTotal;
  /** The part of `receivable` that is already late */
  overdue: PortalTotal;
  nextMonth: PortalTotal;
}

export interface PortalPayment {
  id: number;
  contractId: number;
  contractName: string;
  payerName: string;
  installmentNumber: number;
  totalInstallments: number;
  dueDate: string;
  effectiveDueDate: string;
  status: PaymentResponse['paymentStatus'];
  daysLate: number;
  originalValue: number;
  /** Received, when paid; to pay today, when open; null when cancelled or renegotiated */
  currentValue: number | null;
  paymentDate: string | null;
  expectedPaymentDate: string | null;
  closedAt: string | null;
  /** Date of the agreement that created this installment */
  agreementDate: string | null;
  /** Charged when the contract was cancelled: not one of its installments */
  terminationFee: boolean;
  /** Contacts of the whole contract */
  contactCount: number;
}

export interface PortalContract {
  id: number;
  contractName: string;
  payerName: string | null;
  payments: PortalPayment[];
}

export interface PortalContact {
  id: number;
  contractId: number;
  payerName: string | null;
  direction: 'OUT' | 'IN';
  status: 'SENT' | 'DELIVERED' | 'READ';
  sentAt: string;
}

export interface PortalContactsPage {
  page: number;
  totalPages: number;
  totalElements: number;
  items: PortalContact[];
}

/** Where the client area's screens read from. `month` is "YYYY-MM". */
export interface PortalApi {
  summary(): Promise<PortalSummary>;
  payments(month: string, basis: 'DUE' | 'PAID'): Promise<PortalPayment[]>;
  contract(contractId: number): Promise<PortalContract>;
  contacts(filters: { contractId?: number; page?: number }): Promise<PortalContactsPage>;
}

function createPortalApi(
  baseUrl: string,
  request: (url: string) => Promise<Response>
): PortalApi {
  const get = async <T>(path: string) => handleResponse<T>(await request(`${baseUrl}${path}`));
  return {
    summary: () => get('/summary'),
    payments: (month, basis) => get(`/payments?${new URLSearchParams({ month, basis })}`),
    contract: (contractId) => get(`/contracts/${contractId}`),
    contacts: ({ contractId, page = 0 }) => {
      const params = new URLSearchParams({ page: String(page) });
      if (contractId) params.append('contractId', String(contractId));
      return get(`/contacts?${params}`);
    },
  };
}

async function fetchAsClient(url: string): Promise<Response> {
  const send = (token: string | null) =>
    fetch(url, { headers: { Authorization: `Bearer ${token}` } });

  const sentToken = getClientToken();
  const response = await send(sentToken);
  if (response.status !== 401) return response;

  const currentToken = getClientToken();
  const newToken = currentToken !== sentToken ? currentToken : await refreshClientToken();
  if (!newToken) {
    clientLogout();
    throw new Error('Sessão expirada. Entre novamente.');
  }
  return send(newToken);
}

/** What the signed-in client sees */
/** What the given client sees, for the CP's own session */
export const createPreviewApi = (clientId: number) =>
  createPortalApi(`${API_BASE_URL}/client/${clientId}/portal-preview`, fetchWithAuth);

export const portalApi = createPortalApi(`${API_BASE_URL}/portal`, fetchAsClient);

export interface InviteDetails {
  clientName: string;
  name: string;
  /** null on the first access, when the person still has to give one */
  email: string | null;
}

async function postClientAuth<T>(path: string, body: object): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/auth/client${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return handleResponse<T>(response);
}

export const clientLogin = (email: string, password: string) =>
  postClientAuth<LoginResponse>('/login', { email, password });

export const fetchInvite = (token: string) =>
  postClientAuth<InviteDetails>('/invite', { token });

export const acceptInvite = (data: { token: string; email?: string; password: string }) =>
  postClientAuth<LoginResponse>('/invite/accept', data);
