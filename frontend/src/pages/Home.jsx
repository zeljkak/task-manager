import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { DragDropContext } from "@hello-pangea/dnd";
import TaskCardComponent from "../components/TaskCardComponent.jsx";
import TaskStatusComponent from "../components/TaskStatusComponent.jsx";
import TaskFilterComponent from "../components/TaskFilterComponent.jsx";
import { getDeletedTasks, getTasks, updateTask } from "../services/taskService.js";
import { useAuth } from "../context/useAuth.js";
import { createMaxPageStorage } from "../utils/paginationStorage.js";
import { parseSearchParamsToFilters } from "../utils/filterParams.js";
import { usePaginatedScroll } from "../utils/usePaginatedScroll.js";
import { scrollElementIntoViewCentered } from "../utils/scrollHelpers.js";
import { canEditTask } from "../utils/permissions.js";
import { buildUpdatedSearchParams } from "../utils/searchParamsHelpers.js";

const DEFAULT_FILTERS = {
  text: "",
  assignedToId: "me",
  statusId: "",
  priorityId: "",
  projectId: "",
  hasProject: "",
  dueBefore: "",
  dueAfter: "",
  createdBefore: "",
  createdAfter: "",
  overdue: "",
  hasDueDate: "",
  followedById: "",
  isDeleted: ""
};

const INT_KEYS = ["statusId", "priorityId", "projectId", "followedById"];
const PER_PAGE = 75;

const { readSavedMaxPage, writeSavedMaxPage, clearSavedMaxPage } = createMaxPageStorage(
  "home_fetched_max_page",
  "task page count"
);

const parseFiltersFromSearchParams = (searchParams) =>
  parseSearchParamsToFilters(searchParams, DEFAULT_FILTERS, {
    intKeys: INT_KEYS,
    customParsers: {
      assignedToId: (rawVal) =>
        rawVal !== "me" && rawVal !== "all" && !isNaN(rawVal)
          ? parseInt(rawVal, 10)
          : rawVal,
    },
  });

export default function Home() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tasks, setTasks] = useState([]);
  const [hasMoreByStatus, setHasMoreByStatus] = useState({});
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const [highlightedTaskId, setHighlightedTaskId] = useState(null);
  const highlightTimeoutRef = useRef(null);
  const scrollTargetTaskIdRef = useRef(null);

  const { resetMyTasksKey, isMobile, users = [], statuses = [], priorities = [], projects = [] } = useOutletContext();
  const iconSize = isMobile ? 34 : 24;

  const prevResetKeyRef = useRef(resetMyTasksKey);

  useEffect(() => {
    return () => {
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const targetId = scrollTargetTaskIdRef.current;
    if (!targetId || initialLoading) return;

    const element = document.getElementById(`task-card-${targetId}`);

    if (element) {
      scrollTargetTaskIdRef.current = null;
      scrollElementIntoViewCentered(element);
    }
  }, [highlightedTaskId, tasks, initialLoading]);

  const filters = useMemo(
    () => parseFiltersFromSearchParams(searchParams),
    [searchParams]
  );

  const filterKey = useMemo(() => JSON.stringify(filters), [filters]);

  const updateFilters = useCallback((updates) => {
    setSearchParams((prev) => {
      const normalizedUpdates = { ...updates };
      if (
        Object.prototype.hasOwnProperty.call(normalizedUpdates, "assignedToId") &&
        (normalizedUpdates.assignedToId === "" || normalizedUpdates.assignedToId === "all")
      ) {
        normalizedUpdates.assignedToId = "all";
      }
      return buildUpdatedSearchParams(prev, normalizedUpdates);
    }, { replace: true });
  }, [setSearchParams]);

  const clearAllFilters = () => {
    setSearchParams({ assignedToId: "all" }, { replace: true });
  };

  const fetchSinglePage = useCallback(async (pageNum, { isNewFilter = false, recordMaxPage = true } = {}) => {
    setError("");

    if (isNewFilter) {
      setInitialLoading(true);
    } else {
      setLoadingMore(true);
    }

    try {
      const apiFilters = {
        ...filters,
        assignedToId: filters.assignedToId === "all" ? "" : filters.assignedToId,
        page: pageNum,
        perPage: PER_PAGE,
      };

      // call getDeletedTasks when isDeleted is active/true
      const data = filters.isDeleted
        ? await getDeletedTasks(apiFilters)
        : await getTasks(apiFilters);

      const newTasks = data.tasks || [];
      const more = Boolean(data.hasMore ?? data.has_more);
      const moreByStatus = data.hasMoreByStatus ?? data.has_more_by_status ?? {};

      setTasks((prev) => {
        if (isNewFilter || pageNum === 1) return newTasks;
        const existingIds = new Set(prev.map((item) => item.id));
        const uniqueNewTasks = newTasks.filter((item) => !existingIds.has(item.id));
        return [...prev, ...uniqueNewTasks];
      });

      setHasMoreByStatus(moreByStatus);
      setHasMore(more);
      setPage(pageNum);

      if (recordMaxPage) {
        writeSavedMaxPage(filterKey, pageNum);
      }

      return { newTasks, more };
    } catch (err) {
      console.error("Failed to load tasks:", err);
      setError(err.response?.data?.error || "Failed to load tasks");
      return { newTasks: [], more: false };
    } finally {
      setInitialLoading(false);
      setLoadingMore(false);
    }
  }, [filters, filterKey]);

  const { pageRef, loadPagesUpTo } = usePaginatedScroll({
    fetchSinglePage,
    page,
    hasMore,
  });

  const handleTaskCreated = useCallback((createdTask) => {
    if (createdTask?.id) {
      scrollTargetTaskIdRef.current = createdTask.id;
      setHighlightedTaskId(createdTask.id);
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
      }
      highlightTimeoutRef.current = setTimeout(() => {
        setHighlightedTaskId(null);
      }, 3000);
    }

    const targetPages = Math.max(pageRef.current, readSavedMaxPage(filterKey));
    clearSavedMaxPage();
    loadPagesUpTo(targetPages);
  }, [filterKey, loadPagesUpTo, pageRef]);

  const handleDragEnd = async (result) => {
    const { destination, source, draggableId } = result;

    // dropped outside a valid droppable column or dropped in the same droppable column
    if (!destination) return;
    if (destination.droppableId === source.droppableId) {
      return;
    }

    const taskId = parseInt(draggableId, 10);
    const newStatusId = parseInt(destination.droppableId, 10);

    const targetTask = tasks.find((t) => t.id === taskId);
    if (!targetTask) return;


    if (!canEditTask(user, targetTask)) return;

    const nowIso = new Date().toISOString();

    setTasks((prevTasks) => {
      const remainingTasks = prevTasks.filter((t) => t.id !== taskId);
      const updatedTask = {
        ...targetTask,
        statusId: newStatusId,
        updatedAt: nowIso,
      };

      return [updatedTask, ...remainingTasks];
    });

    try {
      await updateTask(taskId, {
        title: targetTask.title,
        statusId: newStatusId
      });
    } catch (err) {
      console.error("Failed to update status on drag drop:", err);
      clearSavedMaxPage();
      loadPagesUpTo(1);
    }
  };

  useEffect(() => {
    if (resetMyTasksKey > 0 && resetMyTasksKey !== prevResetKeyRef.current) {
      prevResetKeyRef.current = resetMyTasksKey;
      setSearchParams({ assignedToId: "me" }, { replace: true });
    }
  }, [resetMyTasksKey, setSearchParams]);

  useEffect(() => {
    const savedMaxPage = readSavedMaxPage(filterKey);
    loadPagesUpTo(savedMaxPage);
  }, [filterKey, loadPagesUpTo]);

  return (
    <>
      <TaskFilterComponent filters={filters} onFilterChange={updateFilters}
        onClearAll={clearAllFilters} isMobile={isMobile}
        options={{ users, statuses, priorities, projects }}
        buttonOnCreated={handleTaskCreated}
      />

      {initialLoading ? (
        <div className="spinner">
          <p>Loading tasks...</p>
        </div>
      ) : error ? (
        <div className="error-message">
          <p className="error">{error}</p>
        </div>
      ) : (
        <>
          <DragDropContext onDragEnd={handleDragEnd}>
            <div id="all-tasks">
              {statuses.map(taskStatus => {
                const filteredTasks = tasks.filter(task => task.statusId === taskStatus.id);

                return (
                  <TaskStatusComponent key={taskStatus.id} status={taskStatus}
                    filter={filters.statusId} length={filteredTasks.length}
                    hasMore={Boolean(hasMoreByStatus[taskStatus.id])} size={iconSize}
                  >
                    {filteredTasks.map((task, index) => {
                      const canEdit = canEditTask(user, task);
                      return (
                        <TaskCardComponent key={task.id} task={task}
                          index={index} canEdit={canEdit} isMobile={isMobile}
                          isHighlighted={task.id === highlightedTaskId}
                        />
                      );
                    })}
                  </TaskStatusComponent>
                );
              })}
            </div>
          </DragDropContext>
          {loadingMore && <p className="loading">Loading more tasks...</p>}
        </>
      )}
    </>
  );
}