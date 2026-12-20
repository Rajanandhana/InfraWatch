import { authFetch } from '../lib/firebase.ts';

let previewRoleOverride: string | null = null;

export function setApiPreviewRole(role: string | null) {
  previewRoleOverride = role;
}

export async function apiFetch<T>(
  url: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (previewRoleOverride) {
    headers.set('X-Preview-Role', previewRoleOverride);
  }
  const res = await authFetch(url, { ...init, headers });
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    if (contentType.includes('application/json')) {
      const data = await res.json().catch(() => ({}));
      if (data?.error) errMsg = data.error;
    }
    throw new Error(errMsg);
  }
  return res.json() as Promise<T>;
}

export async function uploadImageFile(file: File): Promise<{ url: string; dataUrl: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const resp = await apiFetch<{ url: string }>('/api/uploads', {
    method: 'POST',
    body: JSON.stringify({
      filename: file.name,
      mimeType: file.type,
      dataUrl,
    }),
  });
  return { url: resp.url, dataUrl };
}

export const RISK_COLORS: Record<
  string,
  { hex: string; text: string; bgSoft: string; border: string; label: string }
> = {
  low: {
    hex: '#16A34A',
    text: 'text-[#15803D]',
    bgSoft: 'bg-[#16A34A]/10',
    border: 'border-[#16A34A]/30',
    label: 'Low Risk',
  },
  moderate: {
    hex: '#D97706',
    text: 'text-[#B45309]',
    bgSoft: 'bg-[#D97706]/10',
    border: 'border-[#D97706]/30',
    label: 'Moderate Risk',
  },
  high: {
    hex: '#EA580C',
    text: 'text-[#C2410C]',
    bgSoft: 'bg-[#EA580C]/10',
    border: 'border-[#EA580C]/30',
    label: 'High Risk',
  },
  critical: {
    hex: '#DC2626',
    text: 'text-[#B91C1C]',
    bgSoft: 'bg-[#DC2626]/10',
    border: 'border-[#DC2626]/30',
    label: 'Critical Risk',
  },
};

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  engineer: 'Infrastructure Engineer',
  inspector: 'Field Inspector',
  analyst: 'Data Analyst',
};

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}
