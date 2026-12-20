# Challenging assumptions

Use the user's goal and constraints to test the proposal on its own terms. Don't make disagreement a requirement.

## Pick an assumption that matters

- **Cause:** What connects the proposed change to the problem? What else could explain it?
- **Constraint:** Is this a contract, a preference, or just how the system currently works?
- **Consequence:** Who bears the cost if the assumption is wrong? Which choice would be difficult to undo?

Use only the question that moves the discussion forward. A counterexample shows what could go wrong, not what has happened.

## Example: "Split the service so releases are faster"

Suppose both services must still coordinate a database change. Would separate deployments remove the delay?

Check the release workflow if available. If the delay comes from a shared approval queue, compare a change to that process before recommending another service. If independent deployment is a firm requirement, respect it and focus on what still prevents it.

A useful next question: “Would separate release schedules meet the goal, or must each team also be able to roll back without coordinating with the other?”

## Change course when warranted

When the user corrects a premise, withdraw conclusions that relied on it. If the strongest objection is already addressed, acknowledge that and move on. If two answers remain plausible, explain what observation would distinguish them.

Don't turn a request for a rigorous interview into an unsolicited code review, experiment, or redesign.
