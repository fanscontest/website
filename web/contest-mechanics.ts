export type ContestMechanics = {
  rewards?: {
    name?: string
    awarded_to: string
    reward_type: string
    value: string
    currency?: string
    positions?: number[]
    redemption_condition?: string
  }[]
  submission_zone_configuration?: Record<
    string,
    { title: string; zone_pct_description: string; deduction_pct: number }
  >
  sponsor?: { name?: string }
  enrollment_timing?: { end_at?: string }
}

export function contestMechanics(data: ContestMechanics) {
  return {
    rewards: (data.rewards || [])
      .filter((r) =>
        ['contest_winners', 'group_positions'].includes(r.awarded_to)
      )
      .map((r) => ({
        name:
          r.name ||
          (r.awarded_to === 'contest_winners' ? 'Main Reward' : 'Bonus Reward'),
        amount:
          r.reward_type === 'money'
            ? [r.currency, r.value].filter(Boolean).join(' ')
            : r.value,
        positions: r.awarded_to === 'group_positions' ? r.positions || [] : [],
        condition: r.redemption_condition,
      })),
    sponsor: data.sponsor?.name,
    zones: ['green', 'blue', 'orange', 'red'].flatMap((color) => {
      const zone = data.submission_zone_configuration?.[color + '_zone']
      return zone && typeof zone.deduction_pct === 'number'
        ? [
            {
              title: zone.title,
              zone_pct_description: zone.zone_pct_description,
              deduction_pct: zone.deduction_pct,
            },
          ]
        : []
    }),
    enrollmentEnds: data.enrollment_timing?.end_at,
  }
}
