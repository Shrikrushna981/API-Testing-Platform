/* =========================================================
   API Testing Platform - SQL Server DDL + Stored Procedures
   ========================================================= */

-- Optional:
-- CREATE DATABASE ocr_testing;
-- GO
-- USE ocr_testing;
-- GO

/* =====================
   TABLES
   ===================== */

IF OBJECT_ID('dbo.api_endpoints', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.api_endpoints (
        id              INT IDENTITY(1,1) PRIMARY KEY,
        name            NVARCHAR(255) NOT NULL UNIQUE,
        url             NVARCHAR(1024) NOT NULL,
        method          NVARCHAR(16) NOT NULL,
        headers         NVARCHAR(MAX) NULL,
        CONSTRAINT CK_api_endpoints_headers_json
            CHECK (headers IS NULL OR ISJSON(headers) = 1)
    );
END
GO

IF OBJECT_ID('dbo.test_case_categories', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.test_case_categories (
        id              INT IDENTITY(1,1) PRIMARY KEY,
        name            NVARCHAR(255) NOT NULL UNIQUE
    );
END
GO

IF COL_LENGTH('dbo.test_case_categories', 'name') IS NOT NULL
BEGIN
    IF NOT EXISTS (SELECT 1 FROM dbo.test_case_categories WHERE name = N'Uncategorized')
        INSERT INTO dbo.test_case_categories(name) VALUES (N'Uncategorized');
END
GO

IF OBJECT_ID('dbo.test_cases', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.test_cases (
        id                      INT IDENTITY(1,1) PRIMARY KEY,
        name                    NVARCHAR(255) NOT NULL,
        category_id             INT NOT NULL,
        api_endpoint_id         INT NOT NULL,
        request_json_path       NVARCHAR(2048) NOT NULL,
        truth_json_path         NVARCHAR(2048) NOT NULL,
        validation_rules        NVARCHAR(MAX) NOT NULL CONSTRAINT DF_test_cases_validation_rules DEFAULT N'[]',
        special_cases           NVARCHAR(MAX) NOT NULL CONSTRAINT DF_test_cases_special_cases DEFAULT N'{}',
        is_active               BIT NOT NULL CONSTRAINT DF_test_cases_is_active DEFAULT 1,

        CONSTRAINT FK_test_cases_api_endpoints
            FOREIGN KEY (api_endpoint_id) REFERENCES dbo.api_endpoints(id),

        CONSTRAINT FK_test_cases_categories
            FOREIGN KEY (category_id) REFERENCES dbo.test_case_categories(id),

        CONSTRAINT CK_test_cases_validation_rules_json
            CHECK (ISJSON(validation_rules) = 1),

        CONSTRAINT CK_test_cases_special_cases_json
            CHECK (ISJSON(special_cases) = 1)
    );
END
GO

IF COL_LENGTH('dbo.test_cases', 'category_id') IS NULL
BEGIN
    ALTER TABLE dbo.test_cases ADD category_id INT NULL;
END
GO

IF COL_LENGTH('dbo.test_cases', 'category_id') IS NOT NULL
BEGIN
    UPDATE tc
    SET category_id = c.id
    FROM dbo.test_cases tc
    CROSS JOIN (SELECT TOP 1 id FROM dbo.test_case_categories WHERE name = N'Uncategorized') c
    WHERE tc.category_id IS NULL;
END
GO

IF COL_LENGTH('dbo.test_cases', 'category_id') IS NOT NULL
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM sys.foreign_keys
        WHERE name = 'FK_test_cases_categories'
          AND parent_object_id = OBJECT_ID('dbo.test_cases')
    )
    BEGIN
        ALTER TABLE dbo.test_cases
        ADD CONSTRAINT FK_test_cases_categories
            FOREIGN KEY (category_id) REFERENCES dbo.test_case_categories(id);
    END
END
GO

IF OBJECT_ID('dbo.execution_runs', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.execution_runs (
        id                          INT IDENTITY(1,1) PRIMARY KEY,
        description                 NVARCHAR(1024) NOT NULL CONSTRAINT DF_execution_runs_description DEFAULT N'',
        trigger_type                NVARCHAR(32) NOT NULL CONSTRAINT DF_execution_runs_trigger_type DEFAULT N'MANUAL',
        scheduled_execution_id      INT NULL,
        status                      NVARCHAR(32) NOT NULL CONSTRAINT DF_execution_runs_status DEFAULT N'RUNNING',
        requested_test_case_ids     NVARCHAR(MAX) NOT NULL CONSTRAINT DF_execution_runs_requested_ids DEFAULT N'[]',
        total_tests                 INT NOT NULL CONSTRAINT DF_execution_runs_total_tests DEFAULT 0,
        passed_tests                INT NOT NULL CONSTRAINT DF_execution_runs_passed_tests DEFAULT 0,
        failed_tests                INT NOT NULL CONSTRAINT DF_execution_runs_failed_tests DEFAULT 0,
        started_at                  DATETIME2(3) NOT NULL CONSTRAINT DF_execution_runs_started_at DEFAULT SYSUTCDATETIME(),
        completed_at                DATETIME2(3) NULL,

        CONSTRAINT CK_execution_runs_requested_ids_json
            CHECK (ISJSON(requested_test_case_ids) = 1)
    );
END
GO

IF COL_LENGTH('dbo.execution_runs', 'description') IS NULL
BEGIN
    ALTER TABLE dbo.execution_runs
    ADD description NVARCHAR(1024) NOT NULL CONSTRAINT DF_execution_runs_description DEFAULT N'';
END
GO

IF COL_LENGTH('dbo.execution_runs', 'trigger_type') IS NULL
BEGIN
    ALTER TABLE dbo.execution_runs
    ADD trigger_type NVARCHAR(32) NOT NULL CONSTRAINT DF_execution_runs_trigger_type DEFAULT N'MANUAL';
END
GO

IF COL_LENGTH('dbo.execution_runs', 'scheduled_execution_id') IS NULL
BEGIN
    ALTER TABLE dbo.execution_runs
    ADD scheduled_execution_id INT NULL;
END
GO

IF OBJECT_ID('dbo.scheduled_executions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.scheduled_executions (
        id                      INT IDENTITY(1,1) PRIMARY KEY,
        schedule_type           NVARCHAR(32) NOT NULL,
        execution_mode          NVARCHAR(32) NOT NULL CONSTRAINT DF_scheduled_executions_execution_mode DEFAULT N'SERVER',
        interval_days           INT NULL,
        run_date                DATETIME2(3) NULL,
        run_time                TIME(0) NOT NULL,
        description             NVARCHAR(1024) NOT NULL CONSTRAINT DF_scheduled_executions_description DEFAULT N'',
        test_case_ids           NVARCHAR(MAX) NOT NULL CONSTRAINT DF_scheduled_executions_test_case_ids DEFAULT N'[]',
        is_active               BIT NOT NULL CONSTRAINT DF_scheduled_executions_is_active DEFAULT 1,
        next_run_at             DATETIME2(3) NULL,
        last_executed_at        DATETIME2(3) NULL,
        last_execution_run_id   INT NULL,
        lock_expires_at         DATETIME2(3) NULL,
        created_at              DATETIME2(3) NOT NULL CONSTRAINT DF_scheduled_executions_created_at DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_scheduled_executions_test_case_ids_json CHECK (ISJSON(test_case_ids) = 1)
    );
END
GO

IF COL_LENGTH('dbo.scheduled_executions', 'execution_mode') IS NULL
BEGIN
    ALTER TABLE dbo.scheduled_executions
    ADD execution_mode NVARCHAR(32) NOT NULL CONSTRAINT DF_scheduled_executions_execution_mode DEFAULT N'SERVER';
END
GO

IF COL_LENGTH('dbo.scheduled_executions', 'lock_expires_at') IS NULL
BEGIN
    ALTER TABLE dbo.scheduled_executions
    ADD lock_expires_at DATETIME2(3) NULL;
END
GO

IF OBJECT_ID('dbo.test_results', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.test_results (
        id                  INT IDENTITY(1,1) PRIMARY KEY,
        execution_run_id    INT NOT NULL,
        test_case_id        INT NULL,
        api_endpoint_id     INT NULL,
        status              NVARCHAR(32) NOT NULL,
        http_status_code    INT NULL,
        error_message       NVARCHAR(2048) NULL,
        mismatches          NVARCHAR(MAX) NOT NULL CONSTRAINT DF_test_results_mismatches DEFAULT N'[]',
        response_payload    NVARCHAR(MAX) NULL,
        duration_ms         INT NULL,
        created_at          DATETIME2(3) NOT NULL CONSTRAINT DF_test_results_created_at DEFAULT SYSUTCDATETIME(),

        CONSTRAINT FK_test_results_execution_runs
            FOREIGN KEY (execution_run_id) REFERENCES dbo.execution_runs(id),

        CONSTRAINT FK_test_results_test_cases
            FOREIGN KEY (test_case_id) REFERENCES dbo.test_cases(id),

        CONSTRAINT FK_test_results_api_endpoints
            FOREIGN KEY (api_endpoint_id) REFERENCES dbo.api_endpoints(id),

        CONSTRAINT CK_test_results_mismatches_json
            CHECK (ISJSON(mismatches) = 1),

        CONSTRAINT CK_test_results_response_payload_json
            CHECK (response_payload IS NULL OR ISJSON(response_payload) = 1)
    );
END
GO

/* =====================
   INDEXES
   ===================== */

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_test_cases_api_endpoint_id' AND object_id = OBJECT_ID('dbo.test_cases'))
    CREATE INDEX IX_test_cases_api_endpoint_id ON dbo.test_cases(api_endpoint_id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_test_cases_category_id' AND object_id = OBJECT_ID('dbo.test_cases'))
    CREATE INDEX IX_test_cases_category_id ON dbo.test_cases(category_id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_test_results_execution_run_id' AND object_id = OBJECT_ID('dbo.test_results'))
    CREATE INDEX IX_test_results_execution_run_id ON dbo.test_results(execution_run_id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_test_results_test_case_id' AND object_id = OBJECT_ID('dbo.test_results'))
    CREATE INDEX IX_test_results_test_case_id ON dbo.test_results(test_case_id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_test_results_api_endpoint_id' AND object_id = OBJECT_ID('dbo.test_results'))
    CREATE INDEX IX_test_results_api_endpoint_id ON dbo.test_results(api_endpoint_id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_execution_runs_started_at' AND object_id = OBJECT_ID('dbo.execution_runs'))
    CREATE INDEX IX_execution_runs_started_at ON dbo.execution_runs(started_at DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_execution_runs_scheduled_execution_id' AND object_id = OBJECT_ID('dbo.execution_runs'))
    CREATE INDEX IX_execution_runs_scheduled_execution_id ON dbo.execution_runs(scheduled_execution_id);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_scheduled_executions_next_run_at' AND object_id = OBJECT_ID('dbo.scheduled_executions'))
    CREATE INDEX IX_scheduled_executions_next_run_at ON dbo.scheduled_executions(next_run_at);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_scheduled_executions_lock_expires_at' AND object_id = OBJECT_ID('dbo.scheduled_executions'))
    CREATE INDEX IX_scheduled_executions_lock_expires_at ON dbo.scheduled_executions(lock_expires_at);
GO

/* =====================
   STORED PROCEDURES
   ===================== */

-- API Endpoints
CREATE OR ALTER PROCEDURE dbo.sp_api_endpoint_create
    @name NVARCHAR(255),
    @url NVARCHAR(1024),
    @method NVARCHAR(16),
    @headers NVARCHAR(MAX) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.api_endpoints(name, url, method, headers)
    VALUES (@name, @url, UPPER(@method), @headers);

    SELECT * FROM dbo.api_endpoints WHERE id = SCOPE_IDENTITY();
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_api_endpoint_list
AS
BEGIN
    SET NOCOUNT ON;
    SELECT * FROM dbo.api_endpoints ORDER BY id DESC;
END
GO

-- Test Cases
CREATE OR ALTER PROCEDURE dbo.sp_test_case_create
    @name NVARCHAR(255),
    @category_id INT,
    @api_endpoint_id INT,
    @request_json_path NVARCHAR(2048),
    @truth_json_path NVARCHAR(2048),
    @validation_rules NVARCHAR(MAX),
    @special_cases NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.test_cases(
        name, category_id, api_endpoint_id, request_json_path, truth_json_path, validation_rules, special_cases
    )
    VALUES (
        @name, @category_id, @api_endpoint_id, @request_json_path, @truth_json_path, @validation_rules, @special_cases
    );

    SELECT * FROM dbo.test_cases WHERE id = SCOPE_IDENTITY();
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_test_case_list
AS
BEGIN
    SET NOCOUNT ON;
    SELECT * FROM dbo.test_cases ORDER BY id DESC;
END
GO

-- Execution
CREATE OR ALTER PROCEDURE dbo.sp_execution_run_create
    @description NVARCHAR(1024),
    @requested_test_case_ids NVARCHAR(MAX),
    @total_tests INT
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.execution_runs(description, status, requested_test_case_ids, total_tests, passed_tests, failed_tests)
    VALUES (@description, N'RUNNING', @requested_test_case_ids, @total_tests, 0, 0);

    SELECT * FROM dbo.execution_runs WHERE id = SCOPE_IDENTITY();
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_test_result_insert
    @execution_run_id INT,
    @test_case_id INT = NULL,
    @api_endpoint_id INT = NULL,
    @status NVARCHAR(32),
    @http_status_code INT = NULL,
    @error_message NVARCHAR(2048) = NULL,
    @mismatches NVARCHAR(MAX) = N'[]',
    @response_payload NVARCHAR(MAX) = NULL,
    @duration_ms INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.test_results(
        execution_run_id, test_case_id, api_endpoint_id, status, http_status_code,
        error_message, mismatches, response_payload, duration_ms
    )
    VALUES (
        @execution_run_id, @test_case_id, @api_endpoint_id, @status, @http_status_code,
        @error_message, @mismatches, @response_payload, @duration_ms
    );

    SELECT * FROM dbo.test_results WHERE id = SCOPE_IDENTITY();
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_execution_run_finalize
    @execution_run_id INT,
    @status NVARCHAR(32),
    @passed_tests INT,
    @failed_tests INT
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE dbo.execution_runs
    SET
        status = @status,
        passed_tests = @passed_tests,
        failed_tests = @failed_tests,
        completed_at = SYSUTCDATETIME()
    WHERE id = @execution_run_id;

    SELECT * FROM dbo.execution_runs WHERE id = @execution_run_id;
END
GO

-- Dashboard Metrics + Recent Activity
CREATE OR ALTER PROCEDURE dbo.sp_dashboard_metrics
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @total_apis INT = (SELECT COUNT(*) FROM dbo.api_endpoints);
    DECLARE @total_test_cases INT = (SELECT COUNT(*) FROM dbo.test_cases);
    DECLARE @total_runs INT = (SELECT COUNT(*) FROM dbo.execution_runs);
    DECLARE @total_results INT = (SELECT COUNT(*) FROM dbo.test_results);
    DECLARE @passed_results INT = (SELECT COUNT(*) FROM dbo.test_results WHERE status = N'PASSED');

    SELECT
        @total_apis AS total_apis,
        @total_test_cases AS total_test_cases,
        @total_runs AS total_runs,
        CASE
            WHEN @total_results = 0 THEN CAST(0.00 AS DECIMAL(10,2))
            ELSE CAST((@passed_results * 100.0) / @total_results AS DECIMAL(10,2))
        END AS overall_success_rate;

    SELECT TOP (8)
        tr.execution_run_id,
        ISNULL(tc.name, CONCAT(N'TestCase ID ', ISNULL(CAST(tr.test_case_id AS NVARCHAR(20)), N'N/A'))) AS test_case_name,
        tr.status,
        tr.error_message,
        tr.duration_ms,
        tr.created_at
    FROM dbo.test_results tr
    LEFT JOIN dbo.test_cases tc ON tc.id = tr.test_case_id
    ORDER BY tr.created_at DESC;
END
GO

-- Execution Run History
CREATE OR ALTER PROCEDURE dbo.sp_execution_runs_list
    @limit INT = 50
AS
BEGIN
    SET NOCOUNT ON;

    IF @limit IS NULL OR @limit < 1 SET @limit = 50;
    IF @limit > 500 SET @limit = 500;

    SELECT TOP (@limit)
        id, description, status, total_tests, passed_tests, failed_tests, started_at, completed_at
    FROM dbo.execution_runs
    ORDER BY id DESC;
END
GO
