export function formatDateTime(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatTimeRelative(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return 'Belum pernah';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '-';

  const diffMs = Date.now() - d.getTime();
  const diffSec = Math.floor(diffMs / 1000);

  if (diffSec < 5) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} hari lalu`;
}

export function getSpo2Status(val: number | null | undefined): { label: string; color: string; bg: string } {
  if (val == null) return { label: 'N/A', color: 'text-muted', bg: 'bg-panel border-line text-muted' };
  if (val < 90) {
    return { label: 'Kritis', color: 'text-danger', bg: 'bg-danger/20 border-danger/40 text-danger' };
  }
  if (val == null) return { label: 'N/A', color: 'text-muted', bg: 'bg-panel border-line text-muted' };
  if (val <= 94) {
    return { label: 'Peringatan', color: 'text-warning', bg: 'bg-warning/20 border-warning/40 text-warning' };
  }
  return { label: 'Normal', color: 'text-positive', bg: 'bg-positive/20 border-positive/40 text-positive' };
}

export function getCo2Status(val: number | null | undefined): { label: string; color: string; bg: string } {
  if (val == null) return { label: 'N/A', color: 'text-muted', bg: 'bg-panel border-line text-muted' };
  if (val > 5000) {
    return { label: 'Kritis', color: 'text-danger', bg: 'bg-danger/20 border-danger/40 text-danger' };
  }
  if (val == null) return { label: 'N/A', color: 'text-muted', bg: 'bg-panel border-line text-muted' };
  if (val > 1000) {
    return { label: 'Tinggi', color: 'text-warning', bg: 'bg-warning/20 border-warning/40 text-warning' };
  }
  return { label: 'Aman', color: 'text-positive', bg: 'bg-positive/20 border-positive/40 text-positive' };
}

export function getO2Status(val: number | null | undefined): { label: string; color: string; bg: string } {
  if (val == null) return { label: 'N/A', color: 'text-muted', bg: 'bg-panel border-line text-muted' };
  if (val <= 19.5) {
    return { label: 'Kritis', color: 'text-danger', bg: 'bg-danger/20 border-danger/40 text-danger' };
  }
  return { label: 'Optimal', color: 'text-positive', bg: 'bg-positive/20 border-positive/40 text-positive' };
}

export function getTempStatus(val: number | null | undefined): { label: string; color: string; bg: string } {
  if (val == null) return { label: 'N/A', color: 'text-muted', bg: 'bg-panel border-line text-muted' };
  if (val > 38.0) {
    return { label: 'Tinggi', color: 'text-warning', bg: 'bg-warning/20 border-warning/40 text-warning' };
  }
  return { label: 'Normal', color: 'text-muted', bg: 'bg-panel border-line text-muted' };
}
