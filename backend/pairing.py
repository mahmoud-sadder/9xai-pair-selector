import random
from typing import Iterable


def generate_pairs(
    participant_ids: list[int],
    forbidden_pairs: Iterable[frozenset[int]],
) -> tuple[list[tuple[int, int]], int | None]:
    """Return (pairs, sit_out_id).

    Randomized backtracking perfect matching. Every returned pair is
    guaranteed not to appear in `forbidden_pairs`. If the participant
    count is odd, one randomly chosen participant sits out.
    """
    forbidden = set(forbidden_pairs)
    ids = list(participant_ids)
    random.shuffle(ids)

    sit_out: int | None = None
    if len(ids) % 2 == 1:
        sit_out = ids.pop()

    pairs: list[tuple[int, int]] = []

    def backtrack(remaining: list[int]) -> bool:
        if not remaining:
            return True
        first = remaining[0]
        rest = remaining[1:]
        indices = list(range(len(rest)))
        random.shuffle(indices)
        for idx in indices:
            partner = rest[idx]
            if frozenset({first, partner}) in forbidden:
                continue
            pairs.append((first, partner))
            next_remaining = rest[:idx] + rest[idx + 1 :]
            if backtrack(next_remaining):
                return True
            pairs.pop()
        return False

    if not backtrack(ids):
        raise ValueError(
            "No valid pairing exists with the current constraints. "
            "Reset the cycle or remove some past pairings."
        )

    return pairs, sit_out
