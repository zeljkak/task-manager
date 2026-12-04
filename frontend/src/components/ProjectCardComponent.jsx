import { Draggable } from "@hello-pangea/dnd";
import { useNavigate } from "react-router-dom";
import URLComponent, { formatLinksWithNewLines } from "./URLComponent.jsx";
import UserAvatarComponent from "./UserAvatarComponent.jsx";

function ProjectData({ project, canEdit, isMobile, size }) {
    const formattedDescription = project.projectDescription
        ? formatLinksWithNewLines(project.projectDescription)
        : "";

    return (
        <div className={"project-data"}>
            <p className={"project-description"}>Description:</p>
            <div className={canEdit ? "project-description-editable" : "project-description-readonly"}>
                <URLComponent text={formattedDescription} placeholder="No description provided" />
            </div>
            <br />
            <p className={"project-created-at"}>Date Created:</p>
            <p>{new Date(project?.createdAt).toLocaleDateString("en-GB").replaceAll("/", ".").concat(".")}</p><br />
            <p className={"project-created-by"} style={{display: "inline-flex", paddingRight: "10px"}}>Created By:</p>
            <UserAvatarComponent style={{display: "inline-flex", cursor: isMobile ? "pointer" : "default"}} key={project?.createdBy.id}
                 user={project?.createdBy} size={size} isMobile={isMobile}/><br />
            {project?.attachments?.length > 0 ? <><br/><p className={"project-attachments"}>Attachments:</p></> : ""}
            {project.attachments.map(attachment => (
                <a href={attachment.fileUrl} key={attachment.id}
                target="_blank" rel="noopener noreferrer" className="file-name project-attachment"
                onClick={(e) => e.stopPropagation()}>
                    {attachment.id ? attachment.fileName : ""}
                </a>
             ))}
        </div>
    );
}

function ProjectCardComponent({ project, index = 0, canEdit, isMobile, isHighlighted, size }) {
    const isDragDisabled = !canEdit || isMobile;
    const navigate = useNavigate();
    const handleClick = (e) => {
        // prevent card navigation if clicking inner interactive elements
        if (e.target.closest("a") || e.target.closest("button")) return;

        if (canEdit) {
            navigate(`/projects/${project.id}`);
        }
    };

    return (
        <Draggable draggableId={String(project.id)} index={index} isDragDisabled={isDragDisabled}>
          {(provided, snapshot) => (
            <div ref={provided.innerRef}
            {...provided.draggableProps}
            {...provided.dragHandleProps}
            className={`card ${snapshot.isDragging ? "dragging" : ""}`}
            id={`project-card-${project.id}`}
            data-scroll-target={`project-card-${project.id}`} onClick={handleClick}
            style={{ userSelect: "none", marginBottom: "8px",
              ...provided.draggableProps.style }}>

              <div className={`card-body ${isHighlighted ? "highlight" : ""}`}>
                <h5 className="project-title">{project.projectName}</h5><br />
                <ProjectData project={project} canEdit={canEdit} isMobile={isMobile} size={size} />
              </div>
            </div>
          )}
        </Draggable>
    );
}

export default ProjectCardComponent;