export interface UserProfile {
  email: string;
  displayName: string;
  emailAliases: string[];
}

export interface MeResponse {
  email: string;
  name: string;
  profile: UserProfile | null;
}

export interface Portfolio {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface Workspace {
  id: string;
  portfolioId: string;
  name: string;
  entityType: string;          // LLC, Corp, LP, Trust, etc.
  stateOfFormation: string;
  status: string;              // active, dissolved, pending
  paperosWorkspaceId: string | null;
  paperosWorkspaceUrl: string | null;
  notes: string;
  createdAt: string;
}

export interface EntityRelationship {
  id: string;
  portfolioId: string;
  fromWorkspaceId: string;
  toWorkspaceId: string;
  relationshipType: string;    // subsidiary, parent, affiliate, manager, member, trustee, beneficiary
  ownershipPct: number | null; // 0-100
  notes: string;
  createdAt: string;
}

export interface StateRegistration {
  id: string;
  workspaceId: string;
  state: string;
  regType: string;             // formation, foreign_qualification, dba
  status: string;              // active, pending, expired, due_soon, lapsed
  filedDate: string | null;
  dueDate: string | null;
  notes: string;
  createdAt: string;
}

export interface RegulatoryFiling {
  id: string;
  workspaceId: string;
  filingType: string;          // SEC_Form_D, BOI, Annual_Report, etc.
  description: string;
  status: string;              // filed, pending, due_soon, overdue
  filedDate: string | null;
  dueDate: string | null;
  notes: string;
  createdAt: string;
}
