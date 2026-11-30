/*****************************************************************************
 * Open MCT, Copyright (c) 2014-2024, United States Government
 * as represented by the Administrator of the National Aeronautics and Space
 * Administration. All rights reserved.
 *
 * Open MCT is licensed under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 * http://www.apache.org/licenses/LICENSE-2.0.
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 *
 * Open MCT includes source code licensed under additional open source
 * licenses. See the Open Source Licenses file (LICENSES.md) included with
 * this source code distribution or the Licensing information page available
 * at runtime from the About dialog for additional information.
 *****************************************************************************/

import { createOpenMct, resetApplicationState } from 'utils/testing';

import TelemetryRequestInterceptorRegistry from './TelemetryRequestInterceptor.js';

describe('TelemetryRequestInterceptorRegistry', () => {
  let registry;
  let identifier;
  let request;

  beforeEach(() => {
    registry = new TelemetryRequestInterceptorRegistry();
    identifier = {
      key: 'test-key',
      namespace: 'test-namespace'
    };
    request = {
      start: 0,
      end: 100
    };
  });

  it('registers and retrieves applicable interceptors', () => {
    const interceptor = {
      appliesTo: (id, req) => id.key === 'test-key',
      invoke: (req) => req
    };

    registry.addInterceptor(interceptor);

    const result = registry.getInterceptors(identifier, request);
    expect(result.length).toBe(1);
    expect(result[0]).toBe(interceptor);
  });

  it('filters out non-applicable interceptors', () => {
    const applicableInterceptor = {
      appliesTo: (id, req) => id.key === 'test-key',
      invoke: (req) => req
    };
    const nonApplicableInterceptor = {
      appliesTo: (id, req) => id.key === 'other-key',
      invoke: (req) => req
    };

    registry.addInterceptor(applicableInterceptor);
    registry.addInterceptor(nonApplicableInterceptor);

    const result = registry.getInterceptors(identifier, request);
    expect(result.length).toBe(1);
    expect(result[0]).toBe(applicableInterceptor);
  });

  it('returns interceptors sorted in descending priority order', () => {
    const lowPriority = {
      priority: -100,
      appliesTo: () => true,
      invoke: (req) => req
    };
    const defaultPriority = {
      appliesTo: () => true,
      invoke: (req) => req
    };
    const highPriority = {
      priority: 100,
      appliesTo: () => true,
      invoke: (req) => req
    };

    registry.addInterceptor(lowPriority);
    registry.addInterceptor(defaultPriority);
    registry.addInterceptor(highPriority);

    const result = registry.getInterceptors(identifier, request);
    expect(result.length).toBe(3);
    expect(result[0]).toBe(highPriority);
    expect(result[1]).toBe(defaultPriority);
    expect(result[2]).toBe(lowPriority);
  });

  it('treats missing or undefined priority as default priority 0', () => {
    const positivePriority = {
      priority: 10,
      appliesTo: () => true,
      invoke: (req) => req
    };
    const undefinedPriority = {
      priority: undefined,
      appliesTo: () => true,
      invoke: (req) => req
    };
    const omittedPriority = {
      appliesTo: () => true,
      invoke: (req) => req
    };
    const negativePriority = {
      priority: -10,
      appliesTo: () => true,
      invoke: (req) => req
    };

    registry.addInterceptor(negativePriority);
    registry.addInterceptor(undefinedPriority);
    registry.addInterceptor(positivePriority);
    registry.addInterceptor(omittedPriority);

    const result = registry.getInterceptors(identifier, request);
    expect(result.length).toBe(4);
    expect(result[0]).toBe(positivePriority);
    expect(result[1]).toBe(undefinedPriority);
    expect(result[2]).toBe(omittedPriority);
    expect(result[3]).toBe(negativePriority);
  });

  it('supports functional priority definitions', () => {
    const functionPriorityHigh = {
      priority: (id, req) => (req.start === 0 ? 50 : 0),
      appliesTo: () => true,
      invoke: (req) => req
    };
    const staticPriority = {
      priority: 25,
      appliesTo: () => true,
      invoke: (req) => req
    };

    registry.addInterceptor(staticPriority);
    registry.addInterceptor(functionPriorityHigh);

    const result = registry.getInterceptors(identifier, request);
    expect(result.length).toBe(2);
    expect(result[0]).toBe(functionPriorityHigh);
    expect(result[1]).toBe(staticPriority);
  });
});

describe('TelemetryAPI applyRequestInterceptors integration', () => {
  let openmct;
  let domainObject;

  beforeEach((done) => {
    openmct = createOpenMct();
    openmct.on('start', done);

    domainObject = {
      identifier: {
        key: 'test-obj',
        namespace: 'test-ns'
      },
      type: 'sample-type'
    };

    openmct.startHeadless();
  });

  afterEach(() => {
    return resetApplicationState();
  });

  it('invokes applicable interceptors in descending priority order', async () => {
    const executionOrder = [];

    openmct.telemetry.addRequestInterceptor({
      priority: -10,
      appliesTo: () => true,
      invoke: (req) => {
        executionOrder.push('low');
        return { ...req, low: true };
      }
    });

    openmct.telemetry.addRequestInterceptor({
      priority: 100,
      appliesTo: () => true,
      invoke: (req) => {
        executionOrder.push('high');
        return { ...req, high: true };
      }
    });

    openmct.telemetry.addRequestInterceptor({
      appliesTo: () => true,
      invoke: (req) => {
        executionOrder.push('default');
        return { ...req, default: true };
      }
    });

    const initialRequest = { start: 100, end: 200 };
    const modifiedRequest = await openmct.telemetry.applyRequestInterceptors(
      domainObject,
      initialRequest
    );

    expect(executionOrder).toEqual(['high', 'default', 'low']);
    expect(modifiedRequest.high).toBeTrue();
    expect(modifiedRequest.default).toBeTrue();
    expect(modifiedRequest.low).toBeTrue();
  });
});
