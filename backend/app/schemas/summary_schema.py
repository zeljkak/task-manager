from marshmallow import Schema, fields

class UserSummarySchema(Schema):
    id = fields.Int()
    first_name = fields.Str(data_key="firstName")
    last_name = fields.Str(data_key="lastName")
    avatar = fields.Method("get_avatar", dump_only=True)

    def get_avatar(self, obj):
        attachments = getattr(obj, "profile_attachments", None) or []
        if not attachments:
            return None
        latest = max(attachments, key=lambda a: (a.created_at, a.id))

        from backend.app.schemas.attachment_schema import AttachmentResponseSchema

        return AttachmentResponseSchema(exclude=("created_by", "created_at", "file_type", "file_name",)).dump(latest)

class TaskSummarySchema(Schema):
    id = fields.Int()
    title = fields.Str()
    assigned_to = fields.Nested(UserSummarySchema, data_key="assignedTo")

class ProjectSummarySchema(Schema):
    id = fields.Int()
    project_name = fields.Str(data_key="projectName")
    project_description = fields.Str(data_key="projectDescription")
    archived = fields.Bool()