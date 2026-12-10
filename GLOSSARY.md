# Payment Agent RSI Loop

The system has two cooperating roles: a Payment Agent that performs payment work, and an RSI Agent that improves it from clarified failures. This glossary names those roles and the handoff concepts between them, independently of any particular implementation.

## Language

**Payment Agent**:
The WeCom-driven runtime service that reads payment workbooks, opens approval batches, and renders payment notices.
_Avoid_: RSI Agent, bot, runtime Agent

**RSI Agent**:
The coding-agent role responsible for turning clarified failures into bounded improvements to the Payment Agent. It is not a build target or runtime Agent of the payment service.
_Avoid_: Bot, payment runtime Agent, service

**Handoff Trigger**:
An enumerable failure condition that, after applicant clarification, qualifies for a handoff to the RSI Agent.
_Avoid_: error, exception, failure log

**Clarification Gate**:
The requirement that the Payment Agent ask the applicant for missing information before creating a handoff.
_Avoid_: automatic escalation, retry

**Handoff Package**:
The redacted, schema-bound description of a triggered failure passed to the RSI Agent. It contains structure and counts, never the source workbook or raw business identifiers.
_Avoid_: raw log, workbook dump, error message

**Handoff Triage**:
The decision step that decides whether a clarified failure becomes a Handoff Package. In this phase it is the LLM's only job; it does not produce code changes.
_Avoid_: classification, scoring, patch generation

**Improvement Candidate**:
A bounded, verifiable change proposal produced from a Handoff Package and reviewed before it can affect the Payment Agent.
_Avoid_: patch, hotfix, deploy

## Learning Interface

**Learning Step**:
One bounded stage in a guided track that connects a command, an artifact snapshot and a checkpoint to a specific RSI concept.
_Avoid_: tutorial page, lesson, chapter

**Guided Track**:
An ordered set of Learning Steps that demonstrates one coherent RSI loop without claiming an external benchmark result.
_Avoid_: course, curriculum, benchmark

**Artifact Snapshot**:
A committed, desensitized JSON record of a command's inputs and outputs used by a Learning Step.
_Avoid_: log dump, live result, fixture binary
