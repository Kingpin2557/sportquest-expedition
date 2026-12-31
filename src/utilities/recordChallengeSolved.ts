// Backpack progress stays available locally even when the admin status cannot sync.
export async function recordChallengeSolved(
  challengeId: number,
  animalIds: number[],
): Promise<boolean> {
  try {
    const response = await fetch(`/api/challenges/${challengeId}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ animalIds }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) return false
    const result: unknown = await response.json()
    return Boolean(
      result && typeof result === 'object' && 'correct' in result && result.correct === true,
    )
  } catch {
    return false
  }
}
