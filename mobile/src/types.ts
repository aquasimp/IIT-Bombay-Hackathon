export type Language = 'en' | 'hi';

export type Verdict = 'HIGH' | 'MEDIUM' | 'LOW';

export type AppTab = 'recover' | 'checklist' | 'history';

export interface StepTrace {
  step: string;
  status: 'running' | 'done' | 'skipped' | 'failed' | 'no_entities';
  start_ms: number;
  end_ms: number;
  duration_ms: number;
  xray_trace_id: string;
  details?: Record<string, unknown>;
}

export interface CoercionRuleHit {
  rule_id: string;
  title: string;
  severity: string;
  matched_phrases: string[];
  advisory_id: string;
  advisory_title: string;
  advisory_url: string;
}

export interface MuleMatch {
  entity_id: string;
  vpa?: string;
  account?: string;
  phone?: string;
  ifsc?: string;
  ring_id?: string;
  reports_count?: number;
  scam_type?: string;
  synthetic?: boolean;
}

export interface QuickRead1930 {
  mobile?: string | null;
  bank_or_app?: string | null;
  amount_inr?: number | null;
  timestamp?: string | null;
  utr_rrn?: string | null;
  fraudster_vpa_or_account?: string | null;
  ifsc?: string | null;
}

export interface CaseResponse {
  executionId: string;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED';
  verdict?: Verdict;
  pdfs_optional?: boolean;
  created_at_ms?: number;
  completed_at_ms?: number;
  xray_trace_id?: string;
  error?: string;
  steps?: Record<string, StepTrace>;
  payment?: {
    utr_rrn?: string | null;
    vpa_or_account?: string | null;
    ifsc?: string | null;
    amount?: number | null;
    timestamp?: string | null;
    app_name?: string | null;
  };
  extractor_used?: string;
  coercion?: {
    analysis_method?: string;
    transcript?: string;
    matched_rules?: CoercionRuleHit[];
    matched_rule_count?: number;
    extracted_entities?: {
      phones: string[];
      vpas: string[];
      accounts: string[];
    };
  };
  mule_graph?: {
    status: string;
    matched: boolean;
    syndicate_ring: boolean;
    matches: MuleMatch[];
  };
  quick_read_1930?: QuickRead1930;
  polly?: {
    voice?: string;
    engine?: string;
    characters?: number;
    script?: string;
  };
  ses_alert?: {
    sent: boolean;
    skipped_reason?: string | null;
    error?: string;
    recipient?: string | null;
    message_id?: string | null;
    preview_subject?: string;
    preview_text?: string;
    preview_html?: string;
  };
  vault?: {
    bucket?: string;
    prefix?: string;
    object_lock_mode?: string;
    retention_days?: number;
    retain_until_utc?: string;
    manifest_key?: string;
    manifest_sha256?: string;
    sha256_manifest?: Record<string, string>;
  };
  downloads?: {
    complaint_pdf_url?: string | null;
    bank_letter_pdf_url?: string | null;
    polly_audio_url?: string | null;
    manifest_url?: string | null;
    expires_in_seconds?: number;
  };
  metered_usage?: Record<string, unknown>;
  cost?: {
    region: string;
    currency: string;
    per_run_usd: number;
    per_1000_runs_usd: number;
    breakdown_usd: Record<string, number>;
  };
}

export interface SampleScenario {
  id: string;
  badge: string;
  titleEn: string;
  titleHi: string;
  descEn: string;
  descHi: string;
  imageKey: string;
  audioKey?: string;
  expectedHintEn: string;
  expectedHintHi: string;
}

export interface LocalAttachment {
  uri: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  source: 'gallery' | 'camera' | 'picker' | 'recording' | 'share';
}

export interface SavedCaseSummary {
  executionId: string;
  savedAtMs: number;
  verdict: Verdict;
  synthetic: boolean;
  syndicateRing: boolean;
  quickRead?: QuickRead1930;
  perRunUsd?: number;
}
