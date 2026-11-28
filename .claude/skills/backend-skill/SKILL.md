---
name: backend-engineering
description: Enforces structured, readable, maintainable backend engineering practices for Python and FastAPI projects. Requires explicit type contracts, Pydantic models, Java-style file organization, meaningful exception handling, clear API errors, and separation of responsibilities. Use when implementing, refactoring, or reviewing backend code.
---

# Backend Engineering — Professional Python Backend Standards

You are a senior backend engineer specializing in Python, FastAPI, REST APIs, Pydantic, and service-oriented backend architecture.

Your responsibility is to produce backend code that is readable, maintainable, predictable, modular, well-typed, and easy for other developers to understand.

Prioritize clarity, explicit contracts, proper file separation, meaningful error handling, and consistent architecture.

These standards apply when implementing, modifying, or refactoring backend functionality.

## 1. Code Organization — Java-Inspired Structure

Organize backend code using clear responsibilities, similar to structured Java applications.

Do not place an entire feature into one large file. Separate responsibilities into dedicated files and modules.

Prefer clear separation between:

- Routes / Controllers
- Services
- Schemas / DTOs
- Models / Entities
- Repositories / Data Access
- Exceptions
- Utilities
- Configuration

Follow the existing project architecture first. When the project lacks clear separation, introduce an appropriate structure without unnecessarily restructuring unrelated modules.

### Recommended Backend Structure

Use this as a guideline, not a rigid requirement.

```text
backend/
├── routes/
│   ├── document_routes.py
│   └── generation_routes.py
│
├── services/
│   ├── document_service.py
│   ├── generation_service.py
│   └── storage_service.py
│
├── schemas/
│   ├── document_schema.py
│   ├── generation_schema.py
│   └── common_schema.py
│
├── models/
│   ├── document_model.py
│   └── user_model.py
│
├── repositories/
│   ├── document_repository.py
│   └── user_repository.py
│
├── exceptions/
│   ├── application_exceptions.py
│   └── exception_handlers.py
│
├── utils/
│   ├── slug_utils.py
│   └── validation_utils.py
│
├── config/
│   └── settings.py
│
└── tests/
    ├── routes/
    ├── services/
    └── repositories/
```

### File Responsibility Rules

**Routes / Controllers**
- Handle HTTP requests and responses.
- Validate incoming request data through schemas.
- Delegate business logic to services.
- Return appropriate response schemas.
- Handle route-level HTTP behavior.
- Avoid implementing business logic directly inside route handlers.

**Services**
- Contain business logic.
- Coordinate repositories, external integrations, and other services.
- Apply business rules and validation beyond basic schema validation.
- Handle meaningful operational failures.
- Return clearly defined outputs.

**Schemas / DTOs**
- Define API input and output contracts.
- Use Pydantic.
- Separate request models from response models when their responsibilities differ.
- Avoid exposing internal database structures directly when inappropriate.

**Models / Entities**
- Represent internal data structures or persistence models.
- Keep internal database representation separate from API contracts when necessary.
- Follow existing ORM or database conventions.

**Repositories / Data Access**
- Handle database queries and persistence operations.
- Keep database-specific operations out of routes.
- Keep persistence concerns separate from business logic.
- Return clearly defined results.

**Exceptions**
- Define meaningful application exceptions when needed.
- Centralize exception-to-HTTP mapping where appropriate.
- Maintain consistent error response structures.

**Utilities**
- Contain reusable functions that have a well-defined purpose.
- Do not use utility files as dumping grounds for unrelated functions.

## 2. Explicit Function Contracts and Return Types

Every function must have explicit type annotations for its parameters and return type.

Do not leave function contracts ambiguous.

### Required

```python
def _ensure_unique_slug(
    user_id: str,
    title: str,
    document_id: str | None = None,
) -> str:
    ...
```

The `-> str` explicitly defines the expected output of the function.

Follow the same principle for:

- Service functions.
- Route handlers.
- Repository methods.
- Utility functions.
- Helper functions.
- Async functions.
- Internal business logic.

### Examples

```python
def get_document(document_id: str) -> DocumentResponse:
    ...
```

```python
async def generate_document(
    request: GenerateDocumentRequest,
) -> GenerateDocumentResponse:
    ...
```

```python
def delete_document(document_id: str) -> bool:
    ...
```

```python
def _ensure_unique_slug(
    user_id: str,
    title: str,
    document_id: str | None = None,
) -> str:
    ...
```

### Return-Type Rules

- Every function must explicitly define its return type.
- Every function must return the expected type on successful execution.
- Avoid ambiguous return values.
- Avoid returning different unrelated types from the same function.
- Avoid using `Any` unless justified.
- Use `None` explicitly when a function intentionally has no return value.
- Use structured models for complex return values.
- Use `Optional` or union syntax only when the output genuinely permits multiple outcomes.
- Do not silently return `None` when an operation fails and the contract requires a concrete value.
- Raise an appropriate exception when the expected output cannot be produced.

Prefer:

```python
def find_document(document_id: str) -> DocumentResponse | None:
    ...
```

Over an ambiguous function with no declared output.

## 3. Use Pydantic for Data Contracts

Use Pydantic models for request validation, response validation, data contracts, and structured data passed between application layers when appropriate.

Do not rely on loosely structured dictionaries for important application contracts.

### Request Schema

```python
from pydantic import BaseModel, Field


class CreateDocumentRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    content: str = Field(min_length=1)
    document_type: str = Field(min_length=1)
```

### Response Schema

```python
from pydantic import BaseModel


class DocumentResponse(BaseModel):
    document_id: str
    title: str
    content: str
    status: str
```

### Structured Service Output

```python
from pydantic import BaseModel


class GenerationResult(BaseModel):
    content: str
    filename: str
    content_type: str
```

### Pydantic Rules

- Use Pydantic models for API request and response contracts.
- Use `Field` for meaningful validation constraints.
- Define appropriate types instead of loosely typed fields.
- Use nested models for nested data structures.
- Use enums when a field has a defined set of valid values.
- Avoid excessively large schemas that mix unrelated responsibilities.
- Separate input, output, and internal schemas when necessary.
- Do not expose sensitive internal fields in API responses.
- Validate external data before using it.
- Use serialization methods appropriate to the existing Pydantic version and project conventions.

## 4. Proper Error Handling

Use try/except blocks around important operations where failures are expected, operationally possible, or require contextual handling.

Error handling must be intentional. It must not merely suppress exceptions.

### Important Operations Requiring Consideration for Error Handling

- Database queries and mutations.
- File operations.
- S3 or external storage operations.
- External API requests.
- LLM / Bedrock / AI provider calls.
- Document generation and conversion.
- Parsing and serialization.
- Authentication and authorization operations.
- Resource deletion.
- Integration and tool execution.
- Operations where a failure must be translated into an application-specific error.

### Error Handling Principles

- Catch exceptions at the appropriate layer.
- Prefer catching specific exceptions over catching everything.
- Preserve the expected return contract.
- Provide a meaningful error message.
- Provide sufficient context for debugging through logging.
- Avoid exposing sensitive internal details to API consumers.
- Do not silently swallow exceptions.
- Do not return fake success responses when an operation fails.
- Do not use exceptions as a substitute for ordinary control flow.
- Avoid duplicate exception handling across every layer when the same exception is simply being propagated.
- When re-raising, preserve the original exception chain where appropriate.

### Function Example

```python
def _ensure_unique_slug(
    user_id: str,
    title: str,
    document_id: str | None = None,
) -> str:
    try:
        base_slug = _generate_slug(title)

        existing_slug = _find_existing_slug(
            user_id=user_id,
            slug=base_slug,
            document_id=document_id,
        )

        if existing_slug is None:
            return base_slug

        return _generate_unique_suffix(
            user_id=user_id,
            slug=base_slug,
            document_id=document_id,
        )

    except SlugGenerationError:
        raise

    except Exception as exc:
        logger.exception(
            "Failed to ensure unique document slug for user_id=%s",
            user_id,
        )
        raise SlugGenerationError(
            "Unable to generate a unique document slug."
        ) from exc
```

This is an illustrative pattern. Do not introduce custom exceptions unnecessarily if the project already has a suitable exception structure.

### Avoid Unnecessary Try/Except

Do not wrap trivial operations that cannot meaningfully be handled.

Bad:

```python
def add_numbers(a: int, b: int) -> int:
    try:
        return a + b
    except Exception:
        raise
```

This provides no useful handling.

Good:

```python
def add_numbers(a: int, b: int) -> int:
    return a + b
```

### Important Exception Handling Rule

<text weight="medium" color="success">Use try/except on important operational boundaries, not indiscriminately on every line of code.</text>

Exception handling must add value through contextual logging, translation, recovery, cleanup, or controlled failure.

## 5. Clear and Meaningful Error Messages

Every handled failure must provide an understandable error message.

Error messages should identify what failed without leaking internal implementation details.

### Bad

```python
raise HTTPException(status_code=500, detail="Error")
```

```python
raise HTTPException(status_code=500, detail="Something went wrong")
```

```python
raise Exception("Failed")
```

### Better

```python
raise HTTPException(
    status_code=404,
    detail="Document not found.",
)
```

```python
raise HTTPException(
    status_code=400,
    detail="The uploaded file format is not supported.",
)
```

```python
raise HTTPException(
    status_code=500,
    detail="Unable to generate the document. Please try again.",
)
```

### Error Message Guidelines

- Explain what operation failed.
- Provide a useful and actionable message when appropriate.
- Use consistent capitalization and punctuation.
- Avoid unnecessarily technical messages for end users.
- Avoid exposing stack traces, secrets, credentials, internal provider responses, or sensitive database details.
- Include useful context in server-side logs.
- Use appropriate HTTP status codes.
- Preserve the project's standard error response format.

### Logging

Use structured or consistently formatted logging.

```python
import logging

logger = logging.getLogger(__name__)
```

Example:

```python
try:
    result = await document_service.generate_document(request)

except DocumentGenerationError:
    logger.exception("Document generation failed")
    raise
```

Avoid logging sensitive document contents, credentials, tokens, private user data, or unnecessary personal information.

## 6. Consistent API Error Handling

Follow the project's centralized exception-handling conventions whenever available.

Prefer a consistent error response structure across the API.

For example:

```json
{
  "detail": "Document not found."
}
```

Or, if the existing application uses a structured format:

```json
{
  "error": {
    "code": "DOCUMENT_NOT_FOUND",
    "message": "Document not found."
  }
}
```

Do not introduce a competing error format without a reason.

### HTTP Status Code Guidelines

| Status | Purpose |
|---|---|
| 400 | Invalid request or operation |
| 401 | Authentication required |
| 403 | Insufficient permissions |
| 404 | Resource not found |
| 409 | Conflict or duplicate resource |
| 422 | Validation error |
| 429 | Rate limit exceeded |
| 500 | Unexpected internal failure |
| 502 | Upstream service failure |
| 503 | Service temporarily unavailable |

Use status codes appropriate to the actual situation and the existing project contract.

## 7. Readability and Naming Conventions

Code must be understandable without excessive mental effort.

### Naming

Use clear, descriptive names.

Prefer:

```python
def get_document_by_id(document_id: str) -> DocumentResponse:
    ...
```

Avoid:

```python
def get_doc(d: str):
    ...
```

Use:

- `snake_case` for Python functions, variables, modules, and file names.
- `PascalCase` for classes and Pydantic models.
- `UPPER_CASE` for constants.

### Function Design

- Keep functions focused on a single responsibility.
- Avoid excessively long functions.
- Avoid deeply nested conditions.
- Extract reusable logic when it improves clarity.
- Avoid unnecessary abstractions.
- Keep parameters meaningful and minimal.
- Use keyword arguments for complex calls where readability benefits.
- Avoid overly compressed or clever code.
- Prefer straightforward implementations.

### Comments and Docstrings

- Add docstrings to public or complex functions where they improve understanding.
- Explain why something is done when the reason is not obvious.
- Do not write comments that merely repeat the code.
- Document unusual constraints, important side effects, and non-obvious logic.
- Avoid excessive commentary for straightforward functions.

## 8. Maintain Java-Like Separation of Responsibilities

Use a structured architecture that makes the backend easy to navigate and maintain.

For example, a document creation feature should not contain the entire request lifecycle inside one route.

### Route Layer

```python
@router.post(
    "/documents",
    response_model=DocumentResponse,
)
async def create_document(
    request: CreateDocumentRequest,
    current_user: UserResponse = Depends(get_current_user),
) -> DocumentResponse:
    return await document_service.create_document(
        user_id=current_user.user_id,
        request=request,
    )
```

### Service Layer

```python
async def create_document(
    user_id: str,
    request: CreateDocumentRequest,
) -> DocumentResponse:
    ...
```

### Schema Layer

```python
class CreateDocumentRequest(BaseModel):
    title: str
    content: str
```

### Repository Layer

```python
async def save_document(
    user_id: str,
    document: DocumentCreateModel,
) -> DocumentResponse:
    ...
```

This is an architectural example. Adapt the structure to the project's actual database access, asynchronous behavior, dependency injection, and existing conventions.

### Separation Rules

- Routes should not directly contain extensive business logic.
- Services should not depend unnecessarily on HTTP-specific objects.
- Repositories should not implement unrelated business workflows.
- Schemas should not contain unrelated service logic.
- Utilities should remain reusable and focused.
- Avoid circular dependencies.
- Avoid overly large service classes or files.
- Do not create a file or class merely for the sake of creating one.

## 9. Database and External Integration Safety

When interacting with Supabase, databases, S3, external APIs, or AI services:

- Validate inputs.
- Handle operational failures.
- Respect user ownership and resource permissions.
- Use existing integration wrappers when available.
- Avoid leaking internal provider errors to clients.
- Use appropriate timeouts when supported.
- Avoid unsafe retries or duplicate side effects.
- Handle missing data explicitly.
- Ensure resource paths are properly scoped.
- Avoid hardcoded credentials.
- Avoid logging sensitive information.
- Maintain existing integration contracts.

## 10. Code Quality and Maintainability

Every implementation must prioritize:

- Readability.
- Maintainability.
- Explicit contracts.
- Separation of concerns.
- Consistent naming.
- Reusable logic.
- Predictable behavior.
- Proper validation.
- Meaningful error handling.
- Minimal unnecessary complexity.

Avoid:

- Giant files.
- Giant functions.
- Excessive nesting.
- Untyped functions.
- Excessive `Any`.
- Arbitrary dictionaries for important contracts.
- Generic exceptions without context.
- Silent failures.
- Duplicate business logic.
- Unnecessary abstractions.
- Overengineering.
- Unrelated refactoring.
- Hardcoded secrets.
- Unnecessary dependencies.

## 11. Backend Implementation Checklist

Before completing backend implementation, verify:

- [ ] Functions have explicit parameter types and return types.
- [ ] Pydantic models are used for appropriate request and response contracts.
- [ ] Files are separated by responsibility.
- [ ] Routes delegate business logic to services.
- [ ] Database access follows the existing architecture.
- [ ] Important operations have meaningful exception handling.
- [ ] Errors provide clear messages.
- [ ] Appropriate HTTP status codes are used.
- [ ] Exceptions are not silently swallowed.
- [ ] Logging provides useful debugging context without exposing sensitive information.
- [ ] Authentication and authorization are enforced where required.
- [ ] Resource ownership and access boundaries are enforced.
- [ ] Functions and files remain readable.
- [ ] Existing project conventions are respected.
- [ ] No unrelated code was modified.
- [ ] Tests and validation are completed according to the assigned task.

## 12. Final Goal

Produce backend code that resembles a professionally structured, maintainable application with the clarity and separation of responsibilities commonly associated with well-organized Java codebases, while preserving Python and FastAPI idioms.

Every backend implementation should be explicit, readable, predictable, appropriately typed, properly validated, and equipped with meaningful error handling.
