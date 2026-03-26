const BASE = '/api';

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  me: () => req<import('../types').MeResponse>('GET', '/me'),

  portfolios: {
    list:   ()                  => req<import('../types').Portfolio[]>('GET', '/portfolios'),
    create: (b: Partial<import('../types').Portfolio>) => req<import('../types').Portfolio>('POST', '/portfolios', b),
    update: (id: string, b: Partial<import('../types').Portfolio>) => req<import('../types').Portfolio>('PUT', `/portfolios/${id}`, b),
    delete: (id: string)        => req<void>('DELETE', `/portfolios/${id}`),
  },

  workspaces: {
    list:   (portfolioId: string) => req<import('../types').Workspace[]>('GET', `/portfolios/${portfolioId}/workspaces`),
    create: (portfolioId: string, b: Partial<import('../types').Workspace>) => req<import('../types').Workspace>('POST', `/portfolios/${portfolioId}/workspaces`, b),
    update: (portfolioId: string, id: string, b: Partial<import('../types').Workspace>) => req<import('../types').Workspace>('PUT', `/portfolios/${portfolioId}/workspaces/${id}`, b),
    delete: (portfolioId: string, id: string) => req<void>('DELETE', `/portfolios/${portfolioId}/workspaces/${id}`),
  },

  relationships: {
    list:   (portfolioId: string) => req<import('../types').EntityRelationship[]>('GET', `/portfolios/${portfolioId}/relationships`),
    create: (portfolioId: string, b: Partial<import('../types').EntityRelationship>) => req<import('../types').EntityRelationship>('POST', `/portfolios/${portfolioId}/relationships`, b),
    update: (portfolioId: string, id: string, b: Partial<import('../types').EntityRelationship>) => req<import('../types').EntityRelationship>('PUT', `/portfolios/${portfolioId}/relationships/${id}`, b),
    delete: (portfolioId: string, id: string) => req<void>('DELETE', `/portfolios/${portfolioId}/relationships/${id}`),
  },

  registrations: {
    list:   (workspaceId: string) => req<import('../types').StateRegistration[]>('GET', `/workspaces/${workspaceId}/registrations`),
    create: (workspaceId: string, b: Partial<import('../types').StateRegistration>) => req<import('../types').StateRegistration>('POST', `/workspaces/${workspaceId}/registrations`, b),
    update: (workspaceId: string, id: string, b: Partial<import('../types').StateRegistration>) => req<import('../types').StateRegistration>('PUT', `/workspaces/${workspaceId}/registrations/${id}`, b),
    delete: (workspaceId: string, id: string) => req<void>('DELETE', `/workspaces/${workspaceId}/registrations/${id}`),
  },

  filings: {
    list:   (workspaceId: string) => req<import('../types').RegulatoryFiling[]>('GET', `/workspaces/${workspaceId}/filings`),
    create: (workspaceId: string, b: Partial<import('../types').RegulatoryFiling>) => req<import('../types').RegulatoryFiling>('POST', `/workspaces/${workspaceId}/filings`, b),
    update: (workspaceId: string, id: string, b: Partial<import('../types').RegulatoryFiling>) => req<import('../types').RegulatoryFiling>('PUT', `/workspaces/${workspaceId}/filings/${id}`, b),
    delete: (workspaceId: string, id: string) => req<void>('DELETE', `/workspaces/${workspaceId}/filings/${id}`),
  },
};
