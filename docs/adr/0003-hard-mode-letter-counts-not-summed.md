# Hard mode requires the highest confirmed count from a single attempt, never a sum across attempts

In **Hard mode**, a later **Attempt** must keep every revealed green letter in place and contain every letter confirmed present, at least as many times as confirmed. The confirmed count for a letter is the largest green-plus-yellow count that letter reached in any one earlier **Attempt**, and it is enforced on the server. Counts are not added across attempts: two attempts that each revealed one yellow `E` can both be true of a target that contains a single `E`, so summing them would forbid valid guesses. This matters because it is the exact spot where the obvious implementation is wrong.

## Considered Options

- **Sum confirmed counts across attempts**: simpler, but over-constrains targets with repeated letters and makes some games unwinnable.
- **Check against only the most recent attempt's feedback**: lets a player abandon an earlier confirmed letter.
