const test = require('node:test');
const assert = require('assert');
const { MyClass, Student } = require('./main');

test("Test MyClass's addStudent", () => {
    const myclass = new MyClass()
    const test1 = new Student();
    const test2 = new Student();
    const test3 = {};

    assert.strictEqual(myclass.addStudent(test1), 0);
    assert.strictEqual(myclass.addStudent(test2), 1);
    assert.strictEqual(myclass.addStudent(test3), -1);
});

test("Test MyClass's getStudentById", () => {
    const myclass = new MyClass();
    const test = new Student();
    myclass.addStudent(test);

    assert.strictEqual(myclass.getStudentById(0), myclass.students[0]);
    assert.strictEqual(myclass.getStudentById(1), null);
    assert.strictEqual(myclass.getStudentById(-1), null);
});

test("Test Student's setName", () => {
    const student1 = new Student();
    student1.setName('Joe');
    assert.strictEqual(student1.getName(), 'Joe');

    const student2 = new Student();
    const originalName = student2.getName();
    student2.setName(0);
    assert.strictEqual(student2.getName(), originalName);
});

test("Test Student's getName", () => {
    const student1 = new Student();
    student1.setName('Joe');

    assert.strictEqual(student1.getName(), 'Joe');

    const student2 = new Student();

    assert.strictEqual(student2.getName(), '');
});
