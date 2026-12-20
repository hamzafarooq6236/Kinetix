# UML Use Case Notation Research for Kinetix Phase 2

Access date: **26 October 2026**  
Authority: OMG UML 2.5.1, formal/17-12-05. OMG identifies the [normative specification and metamodel](https://www.omg.org/spec/UML/2.5.1/); the [official PDF](https://www.omg.org/spec/UML/2.5.1/PDF) is the reference for clauses below. Relevant text checked: 18.1.3–18.1.5, printed pages 639–643; generalization notation: 9.2.4.2, printed page 102. Official issue dispositions are cited separately and are not replacements for the specification. Open issue reports describe ambiguities, not adopted new rules.

## Verified notation and semantics

| Element | Rule | OMG reference |
| --- | --- | --- |
| Actor | A role of a user or another interacting system; an association describes participation, not necessarily initiation. | UML 18.1.3 and 18.2.1; [resolved initiation correction](https://issues.omg.org/issues/UML25-412). |
| Subject boundary | A named rectangle may enclose its use-case ellipses. | UML 18.1.4; [boundary notation disposition](https://issues.omg.org/issues/UML25-422). |
| Generalization | Solid line; hollow triangular head points from the specialized classifier toward the general classifier. | [UML 9.2.4.2](https://www.omg.org/spec/UML/2.5.1/PDF). |
| Include | Inserts required included behavior into the including case; dashed open arrow **including case → included case**, labeled **«include»**. | UML 18.1.3–18.1.4; [including/included clarification](https://issues.omg.org/issues/UML25-598). |
| Extend | Adds behavior at extension points; the base remains independently meaningful. Dashed open arrow **extension → base**, labeled **«extend»**. | UML 18.1.3–18.1.4; [extend notation disposition](https://issues.omg.org/issues/UML25-428). |
| Extension condition | The condition controls whether an extension occurs; omitting it does not communicate a conditional branch. | UML 18.1.3; [condition clarification](https://issues.omg.org/issues/UML25-420). |

The specification does not require a human to initiate every use case. OMG explicitly accepted removal of that restriction. Time/event-triggered behavior therefore does not require inventing an Actor to satisfy a drawing convention. [OMG UML25-412](https://issues.omg.org/issues/UML25-412).

Actor generalization is available through Actor's classifier inheritance; it is a different relationship from an Association. OMG's open [UMLR-721](https://issues.omg.org/issues/UMLR-721) documents why the metamodel inheritance must be followed rather than misreading the Actor association restriction as a ban on generalization.

## Kinetix modeling decisions derived from those rules

These are applications of the notation to the approved Kinetix scope, not new features or claims that OMG prescribes this product's workflow.

1. **Keep the subject consistent.** Use **Kinetix** as the whole-platform boundary on all nine actor-organized views. Diagram titles may identify the focus, such as Client or Admin, without turning each focus into a separate software system. Repeated use cases retain one ID and one definition in the catalogue.

2. **Keep internal mechanisms inside the subject.** AG-01–AG-03, CAP-01–CAP-09, the internal ledger, scheduler, queues, and mock-verification mechanism belong to Kinetix. They are not supporting Actor roles in this whole-platform model. They may appear as behavior notes, traceability references, or later design elements. The external model/embedding provider, test-mode Stripe interface, and email provider can be supporting actors where they exchange data with Kinetix. Do not imply that Stripe operates Kinetix's internal escrow ledger or performs its simulated release.

   In the delivered views, rectangular service actors carry the UML **«actor»** keyword. Their names, catalogue entries and placement outside Kinetix identify them as external services; no unstated custom stereotype is needed.

3. **Use hierarchy for shared role behavior, not organizational power.** If a shared abstract Marketplace User actor reduces repetition, Client and Freelancer can specialize it. The same account can play both roles. Admin cannot specialize Client, Freelancer, or a shared role carrying marketplace-only capabilities, because that would imply inherited participation contrary to Admin separation. Shared account-access behavior can instead be associated directly or factored under a more general role whose capabilities are truly common.

4. **Treat an existing session as a precondition.** Keep Sign In as its own interaction. For an already authenticated action, specify the required session, role, verification, ownership, and state in the catalogue/permission matrix. Do not attach «include» Sign In to every use case: that would assert login behavior occurs during each execution. A mandatory authorization/eligibility check can remain a documented step without becoming a separate oval.

5. **Do not use relationships as a lifecycle flowchart.** Avoid chains such as Create PRD → Match → Contract → Fund → Submit → Pay in the use-case diagrams. Those arrows would not specify temporal sequencing. Describe triggers, preconditions, successful outcomes, alternatives, and state restrictions in the catalogue; reserve explicit control-flow/timing notation for later behavior models when required.

6. **Model QA override as conditional behavior.** If shown separately, **Record QA Override «extend» Review/Accept Milestone** points toward the review/acceptance base. Name the base extension point, for example **acceptance decision**, and state **[QA failed or is low confidence, and Client chooses to accept]**. Link Client participation explicitly. A normal QA-pass acceptance does not execute this extension. The original verdict, identity, reason, and accepted version remain recorded. A revision request is an alternative to acceptance, not a mandatory included acceptance step.

7. **Separate acceptance from release eligibility.** Accepting work while escrow is frozen must not promise payment as an unconditional included behavior. Represent automatic release as a separately catalogued system-triggered outcome/use case, or as a documented conditional postcondition of acceptance. Its trigger is the final release gate becoming true: funding, required QA result, Client acceptance or recorded override, and absence of the project hold. Preserve the selected 60-second bound from that final gate. Client/Freelancer actor links denote actual interaction, such as receiving the result; a beneficiary alone need not initiate release. Add no external Timer or System actor. Admin's settlement exception remains distinct from normal acceptance and does not fabricate completion awards.

8. **Keep authorization explicit.** Use plain solid association lines for participation, without arrowheads implying who starts first or who receives control. The catalogue identifies initiating versus supporting actors. The permission matrix defines actual authority; an «include» or «extend» edge does not grant another actor permission. OMG still records open questions about actor associations on included/extension cases, so do not rely on supposed automatic actor inheritance through those edges. [OMG UMLR-286](https://issues.omg.org/issues/UMLR-286), [OMG UMLR-287](https://issues.omg.org/issues/UMLR-287).

## Review checklist for the planned views

- All use cases are inside the named Kinetix boundary; external roles/services remain outside.
- Shared IDs, actor names, included/extended targets, extension conditions, and permission entries agree across views.
- Every «include» means behavior required by its including execution; no mere dependency, prerequisite, alternative, or chronology is mislabeled.
- Every «extend» has a meaningful base, correct arrow direction, and a named extension point/condition recorded in the catalogue when conditional.
- Dual-role account use does not permit self-application or Admin marketplace access; exactly one Freelancer covers all project milestones.
- Automated QA, settlement, notifications, and completion awards do not add actors, AI functions, or features beyond the approved baseline.
- The diagrams document participation and functional scope; coverage/permissions/catalogue text preserve conditions that cannot be read from the drawing alone.
