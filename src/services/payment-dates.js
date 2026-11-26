export const paymentGraceDays = 10;
export const monthlyPaymentCents = 35000;
const dayMs = 86_400_000;

export function daysUntil(from, to) {
    return (Date.parse(to) - Date.parse(from)) / dayMs;
}

export function graceDeadline(due) {
    return new Date(Date.parse(due) + paymentGraceDays * dayMs).toISOString().slice(0, 10);
}

export function renewalStart(paidOn, due) {
    return due && paidOn >= due && paidOn <= graceDeadline(due) ? due : paidOn;
}

export function addPaymentMonths(from, offset) {
    const [year, month, day] = from.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month + offset, 0)).getUTCDate();
    return new Date(Date.UTC(year, month - 1 + offset, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

export function scheduledPaymentDate(period, billingDay) {
    const [year, month] = period.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return `${period}-${String(Math.min(lastDay, billingDay)).padStart(2, '0')}`;
}

export function coveredThrough(payments, on) {
    const ranges = payments.filter(row => row.coverage_from && row.coverage_to)
        .sort((a, b) => a.coverage_from.localeCompare(b.coverage_from) || a.coverage_to.localeCompare(b.coverage_to));
    let due = null;
    for (const row of ranges) {
        if (row.coverage_from > on && (!due || row.coverage_from > due)) break;
        if (!due || row.coverage_to > due) due = row.coverage_to;
    }
    return due;
}
