"""
Authenticated Action Execution Endpoints (/api/v1/actions).
Strictly separates write operations from read-only MCP tool discovery.
"""

from typing import Any, Callable, Dict
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.security import TenantContext, verify_tenant_context
from app.mcp_server.tools.gmail_tool import gmail_send_email
from app.mcp_server.tools.jira_tool import jira_create_issue
from app.mcp_server.tools.org_context import org_runtime_scope

router = APIRouter(prefix="/api/v1/actions", tags=["Action Execution"])

WRITE_ACTION_REGISTRY: Dict[str, Dict[str, Any]] = {
    "gmail_send_email": {
        "permission": "actions.send_email",
        "handler": gmail_send_email,
    },
    "jira_create_issue": {
        "permission": "actions.write_jira",
        "handler": jira_create_issue,
    },
}


class ExecuteActionRequest(BaseModel):
    tool_name: str = Field(..., min_length=1)
    arguments: Dict[str, Any] = Field(default_factory=dict)


@router.post("/execute")
async def execute_confirmed_action(
    payload: ExecuteActionRequest,
    tenant: TenantContext = Depends(verify_tenant_context),
):
    """
    Executes a user-confirmed write action strictly inside the caller's
    organization credential scope after verifying write permissions.
    """
    spec = WRITE_ACTION_REGISTRY.get(payload.tool_name)
    if not spec:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Action '{payload.tool_name}' is not registered as an executable action.",
        )

    required_perm = spec["permission"]
    if tenant.is_authenticated_context:
        if tenant.role != "super_admin" and required_perm not in tenant.permissions:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permission denied: missing '{required_perm}'.",
            )

    handler: Callable[..., Dict[str, Any]] = spec["handler"]
    try:
        with org_runtime_scope(
            org_id=tenant.org_id,
            credentials=tenant.org_credentials,
            company_email=tenant.company_email,
            strict_org_mode=tenant.strict_org_mode,
        ):
            result = handler(**(payload.arguments or {}))
    except TypeError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid arguments for '{payload.tool_name}': {exc}",
        ) from exc

    has_error = bool(isinstance(result, dict) and result.get("error"))
    return {
        "success": not has_error,
        "tool_name": payload.tool_name,
        "result": result,
    }
