from marshmallow import Schema, fields
from marshmallow import validates, ValidationError

from backend.app.schemas.attachment_schema import AttachmentResponseSchema
from backend.app.schemas.priority_schema import PriorityResponseSchema
from backend.app.schemas.summary_schema import ProjectSummarySchema, UserSummarySchema, TaskSummarySchema


def _sort_related_by_id(obj):
    items = getattr(obj, "all_related", None) or []
    return sorted(items, key=lambda item: item.id if hasattr(item, "id") else item["id"])

class TaskSchema(Schema):
    title = fields.Str(required=True)
    description = fields.Str(allow_none=True)

    status_id = fields.Int(allow_none=True, data_key="statusId")
    priority_id = fields.Int(allow_none=True, data_key="priorityId")
    project_id = fields.Int(allow_none=True, data_key="projectId")

    assigned_to_id = fields.Int(allow_none=True, data_key="assignedToId")

    due_date = fields.Date(allow_none=True, data_key="dueDate")
    estimated_hours = fields.Int(allow_none=True, data_key="estimatedHours")

    @validates("title")
    def validate_title(self, value, **kwargs):
        if len(value.strip()) < 1:
            raise ValidationError("Title cannot be blank.")

class TaskRelationSchema(Schema):
    related_task_id = fields.Int(required=True, data_key="relatedTaskId")

    @validates("related_task_id")
    def validate_related_task_id(self, value, **kwargs):
        if value < 1:
            raise ValidationError("Related task ID cannot be zero.")

class TaskResponseSchema(Schema):
    id = fields.Int()
    title = fields.Str()
    description = fields.Str()
    assigned_to = fields.Nested(UserSummarySchema, data_key="assignedTo")
    due_date = fields.Date(data_key="dueDate")
    estimated_hours = fields.Int(data_key="estimatedHours")
    status_id = fields.Int(data_key="statusId")
    priority = fields.Nested(PriorityResponseSchema)
    project = fields.Nested(ProjectSummarySchema)
    created_at = fields.DateTime(data_key="createdAt")
    created_by = fields.Nested(UserSummarySchema, data_key="createdBy")
    followers = fields.Nested(UserSummarySchema, many=True)
    related = fields.Method("get_related")
    attachments = fields.Nested(AttachmentResponseSchema, many=True)

    def get_related(self, obj):
        sorted_items = _sort_related_by_id(obj)
        return TaskSummarySchema(many=True).dump(sorted_items)

class TaskFollowersResponseSchema(Schema):
    id = fields.Int()
    followers = fields.Nested(UserSummarySchema, many=True)

class TaskRelationResponseSchema(Schema):
    id = fields.Int()
    related = fields.Method("get_related")

    def get_related(self, obj):
        sorted_items = _sort_related_by_id(obj)
        return TaskSummarySchema(many=True).dump(sorted_items)

class TaskResponseSchemaForAdmin(Schema):
    id = fields.Int()
    title = fields.Str()
    assigned_to = fields.Nested(UserSummarySchema, data_key="assignedTo")
    is_deleted = fields.Bool(data_key="isDeleted")
