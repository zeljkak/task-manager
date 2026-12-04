import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { DragDropContext } from "@hello-pangea/dnd";
import TaskCardComponent from "../components/TaskCardComponent.jsx";
import TaskStatusComponent from "../components/TaskStatusComponent.jsx";
import TaskFilterComponent from "../components/TaskFilterComponent.jsx";
import { getDeletedTasks, getTasks, updateTask } from "../services/taskService.js";
import { useAuth } from "../context/useAuth.js";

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
const HOME_MAX_PAGE_KEY = "home_fetched_max_page";

const parseFiltersFromSearchParams = (searchParams) => {
  const current = { ...DEFAULT_FILTERS };

  for (const key of Object.keys(DEFAULT_FILTERS)) {
    if (!searchParams.has(key)) continue;

    const rawVal = searchParams.get(key);

    if (INT_KEYS.includes(key) && rawVal !== "" && !isNaN(rawVal)) {
      current[key] = parseInt(rawVal, 10);
    } else if (key === "assignedToId" && rawVal !== "me" && rawVal !== "all" && !isNaN(rawVal)) {
      current[key] = parseInt(rawVal, 10);
    } else if (rawVal === "true" || rawVal === "false") {
      current[key] = rawVal === "true";
    } else {
      current[key] = rawVal;
    }
  }
  return current;
};

const readSavedMaxPage = (filterKey) => {
  try {
    const raw = sessionStorage.getItem(HOME_MAX_PAGE_KEY);
    if (!raw) return 1;

    const parsed = JSON.parse(raw);
    if (!parsed || parsed.filterKey !== filterKey) return 1;

    const maxPage = parseInt(parsed.maxPage, 10);
    return Number.isFinite(maxPage) && maxPage > 1 ? maxPage : 1;
  } catch (err) {
    console.warn("Failed to read saved task page count:", err);
    return 1;
  }
};

const writeSavedMaxPage = (filterKey, maxPage) => {
  try {
    const existing = readSavedMaxPage(filterKey);
    const nextMaxPage = Math.max(existing, maxPage);
    sessionStorage.setItem(
      HOME_MAX_PAGE_KEY,
      JSON.stringify({ filterKey, maxPage: nextMaxPage })
    );
  } catch (err) {
    console.warn("Failed to save task page count:", err);
  }
};

const clearSavedMaxPage = () => {
  try {
    sessionStorage.removeItem(HOME_MAX_PAGE_KEY);
  } catch (err) {
    console.warn("Failed to clear saved task page count:", err);
  }
};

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

  const pageRef = useRef(1);
  const hasMoreRef = useRef(false);
  const fetchingRef = useRef(false);

  const [highlightedTaskId, setHighlightedTaskId] = useState(null);
  const highlightTimeoutRef = useRef(null);
  const scrollTargetTaskIdRef = useRef(null);

  const { resetMyTasksKey, isMobile, users = [], statuses = [], priorities = [], projects = [] } = useOutletContext();
  const iconSize = isMobile ? 34 : 24;

  const prevResetKeyRef = useRef(resetMyTasksKey);

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    hasMoreRef.current = hasMore;
  }, [hasMore]);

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

    const element =
      document.getElementById(`task-card-${targetId}`);

    if (element) {
      scrollTargetTaskIdRef.current = null;
      requestAnimationFrame(() => {
        element.scrollIntoView({
          behavior: "smooth",
          block: "center",
          inline: "center"
        });
      });
    }
  }, [highlightedTaskId, tasks, initialLoading]);

  const filters = useMemo(
    () => parseFiltersFromSearchParams(searchParams),
    [searchParams]
  );

  const filterKey = useMemo(() => JSON.stringify(filters), [filters]);

  const updateFilters = useCallback((updates) => {
    setSearchParams(prev => {
      const newParams = new URLSearchParams(prev);

      Object.entries(updates).forEach(([key, val]) => {
        if (key === "assignedToId" && (val === "" || val === "all")) {
          newParams.set("assignedToId", "all");
        } else if (val !== undefined && val !== null && val !== "") {
          newParams.set(key, String(val));
        } else {
          newParams.delete(key);
        }
      });

      return newParams;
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
      pageRef.current = pageNum;
      hasMoreRef.current = more;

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

  const loadPagesUpTo = useCallback(async (targetMaxPage) => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;

    try {
      const firstResult = await fetchSinglePage(1, { isNewFilter: true, recordMaxPage: true });
      let canContinue = firstResult.more;

      for (let p = 2; p <= targetMaxPage && canContinue; p++) {
        const nextResult = await fetchSinglePage(p, { isNewFilter: false, recordMaxPage: true });
        canContinue = nextResult.more;
      }
    } finally {
      fetchingRef.current = false;
    }
  }, [fetchSinglePage]);

  const fetchNextPage = useCallback(async () => {
    if (fetchingRef.current || !hasMoreRef.current) return;
    fetchingRef.current = true;
    try {
      const nextPage = pageRef.current + 1;
      await fetchSinglePage(nextPage, { isNewFilter: false, recordMaxPage: true });
    } finally {
      fetchingRef.current = false;
    }
  }, [fetchSinglePage]);

  const fetchNextPageRef = useRef(fetchNextPage);
  useEffect(() => {
    fetchNextPageRef.current = fetchNextPage;
  }, [fetchNextPage]);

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
  }, [filterKey, loadPagesUpTo]);


  const handleDragEnd = async (result) => {
    const { destination, source, draggableId } = result;

    // Dropped outside a valid droppable column or dropped in the same droppable column
    if (!destination) return;
    if (destination.droppableId === source.droppableId) {
      return;
    }

    const taskId = parseInt(draggableId, 10);
    const newStatusId = parseInt(destination.droppableId, 10);

    const targetTask = tasks.find((t) => t.id === taskId);
    if (!targetTask) return;

    const canEdit = Boolean(
      user && (
        targetTask?.createdBy?.id === user.id ||
        targetTask?.assignedTo?.id === user.id ||
        user.roleId === 1
      )
    );
    if (!canEdit) return;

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

  useEffect(() => {
    const scrollContainer = document.getElementById("content") || window;

    const handleVerticalScroll = () => {
      const target =
        scrollContainer === window
          ? document.documentElement
          : scrollContainer;

      const { scrollTop, scrollHeight, clientHeight } = target;
      const isBottom = scrollHeight - scrollTop - clientHeight <= 150;

      if (isBottom && hasMoreRef.current && !fetchingRef.current) {
        fetchNextPageRef.current();
      }
    };

    scrollContainer.addEventListener("scroll", handleVerticalScroll);
    return () => scrollContainer.removeEventListener("scroll", handleVerticalScroll);
  }, []);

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
                      const canEdit = Boolean(
                        user && (
                          task?.createdBy?.id === user.id ||
                          task?.assignedTo?.id === user.id ||
                          user.roleId === 1
                        )
                      );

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