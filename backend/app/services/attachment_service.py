from backend.app import constants
from backend.app.utils.file_storage import delete_file

from backend.app.exceptions.http_exceptions import ForbiddenError, NotFoundError, ServiceUnavailableError, BadRequestError
from backend.app.models.attachment_model import Attachment
from backend.app.services.task_service import TaskService
from backend.app.services.project_service import ProjectService
from backend.app.services.comment_service import CommentService
from backend.app.services.user_service import UserService
from backend.app.repositories.attachment_repository import AttachmentRepository


class AttachmentService:

    @staticmethod
    def get_attachment_by_id(attachment_id):
        attachment = AttachmentRepository.get_by_id(attachment_id)

        if not attachment:
            raise NotFoundError("Attachment not found")

        return attachment

    @staticmethod
    def get_task_attachments(task_id):
        task = TaskService.get_task_by_id(task_id)
        return task.attachments

    @staticmethod
    def get_project_attachments(project_id):
        project = ProjectService.get_project_by_id(project_id)
        return project.attachments

    @staticmethod
    def get_comment_attachments(comment_id):
        comment = CommentService.get_comment_by_id(comment_id)
        return comment.attachments

    @staticmethod
    def create_task_attachment(task_id, user_id, file_data):
        task = TaskService.get_task_by_id(task_id)
        UserService.get_user_by_id(user_id)

        attachment = Attachment(
            file_url=file_data["file_url"],
            file_name=file_data["file_name"],
            file_type=file_data["file_type"],
            task_id=task.id,
            created_by_id=user_id
        )

        return AttachmentRepository.create(attachment)

    @staticmethod
    def create_project_attachment(project_id, user_id, file_data):
        project = ProjectService.get_project_by_id(project_id)
        UserService.get_user_by_id(user_id)

        attachment = Attachment(
            file_url=file_data["file_url"],
            file_name=file_data["file_name"],
            file_type=file_data["file_type"],
            project_id=project.id,
            created_by_id=user_id
        )

        return AttachmentRepository.create(attachment)

    @staticmethod
    def create_comment_attachment(comment_id, user_id, file_data):
        comment = CommentService.get_comment_by_id(comment_id)
        UserService.get_user_by_id(user_id)

        attachment = Attachment(
            file_url=file_data["file_url"],
            file_name=file_data["file_name"],
            file_type=file_data["file_type"],
            comment_id=comment.id,
            created_by_id=user_id
        )

        return AttachmentRepository.create(attachment)

    @staticmethod
    def create_profile_attachment(user_id, file_data, pos_x=50, pos_y=50):
        user = UserService.get_user_by_id(user_id)

        attachment = Attachment(
            file_url=file_data["file_url"],
            file_name=file_data["file_name"],
            file_type=file_data["file_type"],
            pos_x=max(0, min(100, int(pos_x))),
            pos_y=max(0, min(100, int(pos_y))),
            user_id=user.id,
            created_by_id=user.id
        )

        return AttachmentRepository.create(attachment)

    @staticmethod
    def update_attachment_position(attachment_id, user_id, pos_x=None, pos_y=None):
        if attachment_id is None:
            raise BadRequestError("attachmentId is required")
        if pos_x is None and pos_y is None:
            raise BadRequestError("At least one of posX or posY is required")

        attachment = AttachmentService.get_attachment_by_id(attachment_id)
        user = UserService.get_user_by_id(user_id)

        if user.id != attachment.created_by_id:
            raise ForbiddenError("Cannot update attachment")

        try:
            if pos_x is not None:
                attachment.pos_x = max(0, min(100, int(pos_x)))
            if pos_y is not None:
                attachment.pos_y = max(0, min(100, int(pos_y)))
        except (TypeError, ValueError) as exc:
            raise BadRequestError("posX and posY must be valid integers between 0 and 100") from exc

        return AttachmentRepository.update(attachment)

    @staticmethod
    def delete_attachment(attachment_id, user_id):
        attachment = AttachmentService.get_attachment_by_id(attachment_id)
        user = UserService.get_user_by_id(user_id)

        if user.id != attachment.created_by_id and user.role_id != constants.ADMIN_ID:
            raise ForbiddenError("Cannot delete attachment")

        try:
            delete_file(attachment.file_url)
        except Exception as e:
            raise ServiceUnavailableError("Problem with file system") from e

        return AttachmentRepository.delete(attachment)