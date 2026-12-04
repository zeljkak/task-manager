from backend.app.models.project_model import Project
from backend.app.extensions.db import db
from backend.app.exceptions.http_exceptions import ServiceUnavailableError

class ProjectRepository:
    @staticmethod
    def get_by_id(project_id):
        try:
            project = Project.query.get(project_id)
            if not project:
                return None
            return project
        except Exception as e:
            raise ServiceUnavailableError("Database unavailable") from e

    @staticmethod
    def get_by_name(name):
        try:
            project = Project.query.filter_by(project_name=name).first()
            if not project:
                return None
            return project
        except Exception as e:
            raise ServiceUnavailableError("Database unavailable") from e


    @staticmethod
    def get_active_projects():
        try:
            projects = Project.query.filter_by(archived=False).all()
            return projects
        except Exception as e:
            raise ServiceUnavailableError("Database unavailable") from e

    @staticmethod
    def get_projects_list():
        try:
            return Project.query.order_by(Project.created_at.desc(), Project.id.desc()).all()
        except Exception as e:
            raise ServiceUnavailableError("Database unavailable") from e


    @staticmethod
    def get_projects(text=None, created_by_id=None, created_before=None, created_after=None, page=1, per_page=5):
        try:
            base_query = Project.query

            if text and text.strip():
                base_query = base_query.filter(
                    Project.project_name.ilike(f"%{text}%") |
                    Project.project_description.ilike(f"%{text}%")
                )

            if created_by_id is not None:
                base_query = base_query.filter(Project.created_by_id == created_by_id)

            if created_before is not None:
                base_query = base_query.filter(Project.created_at <= created_before)

            if created_after is not None:
                base_query = base_query.filter(Project.created_at >= created_after)

            offset = (page - 1) * per_page
            fetch_limit = per_page + 1

            all_projects = []
            has_more_by_status = {}
            any_has_more = False

            for status_key, archived_flag in [("active", False), ("archived", True)]:
                status_items = (
                    base_query
                    .filter(Project.archived == archived_flag)
                    .order_by(Project.created_at.desc(), Project.id.desc())
                    .offset(offset)
                    .limit(fetch_limit)
                    .all()
                )

                status_has_more = len(status_items) > per_page
                has_more_by_status[status_key] = status_has_more
                if status_has_more:
                    any_has_more = True

                all_projects.extend(status_items[:per_page])

            return {
                "projects": all_projects,
                "has_more": any_has_more,
                "has_more_by_status": has_more_by_status,
            }

        except Exception as e:
            raise ServiceUnavailableError("Database unavailable") from e


    @staticmethod
    def create(project):
        try:
            db.session.add(project)
            db.session.commit()
            return project
        except Exception as e:
            db.session.rollback()
            raise ServiceUnavailableError("Database unavailable") from e


    @staticmethod
    def update(project):
        try:
            db.session.commit()
            return project

        except Exception as e:
            db.session.rollback()
            raise ServiceUnavailableError("Database unavailable") from e


    @staticmethod
    def delete(project):
        try:
            db.session.delete(project)
            db.session.commit()

        except Exception as e:
            db.session.rollback()
            raise ServiceUnavailableError("Database unavailable") from e