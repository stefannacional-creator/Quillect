export type DocumentStatus = "draft" | "published" | "archived";

export interface DocumentSummary {
  id: string;
  title: string;
  slug: string;
  tags: string[];
  status: DocumentStatus;
  created_at: string;
  updated_at: string;
}

export interface DocumentRecord extends DocumentSummary {
  user_id: string;
  content: string;
}

export interface DocumentsResponse {
  items: DocumentSummary[];
  total: number;
  page: number;
  per_page: number;
}

export interface DashboardStats {
  total_documents: number;
  by_status: Record<DocumentStatus, number>;
  recent_documents: DocumentSummary[];
  top_tags: Array<{ tag: string; count: number }>;
}
