export const trainingDays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export function readTrainingPlan(value = '') {
    const initial = { general: '', days: trainingDays.map(() => '') };
    if (value.startsWith('{')) {
        try {
            const plan = JSON.parse(value);
            if (plan.format === 'weekly' && typeof plan.general === 'string'
                && Array.isArray(plan.days) && plan.days.length === trainingDays.length
                && plan.days.every(day => typeof day === 'string')) return { general: plan.general, days: plan.days };
        } catch {}
    }
    return { ...initial, general: value };
}
